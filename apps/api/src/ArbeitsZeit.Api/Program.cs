using ArbeitsZeit.Api.Endpoints;
using ArbeitsZeit.Api.Auth;
using ArbeitsZeit.Application.Abstractions;
using ArbeitsZeit.Application.Auth;
using ArbeitsZeit.Infrastructure;
using ArbeitsZeit.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Scalar.AspNetCore;

var builder = WebApplication.CreateBuilder(args);

// RFC 9457 ProblemDetails
builder.Services.AddProblemDetails();

// HttpContext & verified JWT tenant context
builder.Services.AddHttpContextAccessor();
builder.Services.AddScoped<ITenantContext, HttpContextTenantContext>();

// Infrastructure (EF Core 9 + Npgsql + RLS interceptors + AuditLogService)
builder.Services.AddArbeitsZeitInfrastructure(builder.Configuration);

// Native OpenAPI 3.1 contract
builder.Services.AddOpenApi("v1", options =>
{
    options.AddDocumentTransformer((document, _, _) =>
    {
        document.Info = new()
        {
            Title = "ArbeitsZeit API",
            Version = "v1",
            Description = "Multi-tenant DSGVO-compliant German medical practice employee management API (NRW default, PostgreSQL RLS enforced)."
        };
        return Task.CompletedTask;
    });
});

// Strict CORS allow-list
var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>()
    ?? builder.Configuration["FRONTEND_ORIGIN"]?.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries)
    ?? [];

builder.Services.AddCors(options =>
{
    options.AddPolicy("FrontendPolicy", policy =>
    {
        if (allowedOrigins.Length > 0)
        {
            policy.WithOrigins(allowedOrigins)
                  .AllowAnyHeader()
                  .AllowAnyMethod()
                  .AllowCredentials();
        }
    });
});

// Keycloak OAuth 2.1 / OIDC JWT Bearer authentication
var authority = builder.Configuration["Auth:Authority"] ?? "http://localhost:8081/realms/arbeitszeit";
var metadataAddress = builder.Configuration["Auth:MetadataAddress"];
var audience = builder.Configuration["Auth:Audience"] ?? "arbeitszeit-api";
var requireHttps = builder.Configuration.GetValue("Auth:RequireHttpsMetadata", true);
var validIssuers = builder.Configuration.GetSection("Auth:ValidIssuers").Get<string[]>();
if (validIssuers is null or { Length: 0 })
{
    validIssuers = builder.Configuration["Auth:ValidIssuers"]?
        .Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries);
}

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.Authority = authority;
        if (!string.IsNullOrWhiteSpace(metadataAddress))
            options.MetadataAddress = metadataAddress;
        options.Audience = audience;
        options.RequireHttpsMetadata = requireHttps;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuers = validIssuers is { Length: > 0 } ? validIssuers : [authority],
            ValidateAudience = true,
            ValidateLifetime = true,
            RoleClaimType = "role",
            NameClaimType = "name",
            ClockSkew = TimeSpan.FromMinutes(1)
        };
    });

// Tenant-scoped RBAC authorization policies
builder.Services.AddAuthorization(options =>
{
    options.AddPolicy(AuthorizationPolicies.PraxisleitungOnly, policy =>
        policy.RequireAuthenticatedUser()
              .RequireClaim("practice_id")
              .RequireRole(PracticeRoles.Praxisleitung));

    options.AddPolicy(AuthorizationPolicies.ManagerOrAbove, policy =>
        policy.RequireAuthenticatedUser()
              .RequireClaim("practice_id")
              .RequireRole(PracticeRoles.Praxisleitung, PracticeRoles.Teamleitung));

    options.AddPolicy(AuthorizationPolicies.PracticeMember, policy =>
        policy.RequireAuthenticatedUser()
              .RequireClaim("practice_id")
              .RequireRole(PracticeRoles.Praxisleitung, PracticeRoles.Teamleitung, PracticeRoles.Mitarbeiterin));
});

var app = builder.Build();

// Map AuditReasonRequiredException to 400 RFC 9457 ProblemDetails
app.UseExceptionHandler(exceptionApp =>
{
    exceptionApp.Run(async context =>
    {
        var exception = context.Features.Get<IExceptionHandlerFeature>()?.Error;
        if (exception is AuditReasonRequiredException reasonEx)
        {
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            await Results.Problem(
                title: "Begründung erforderlich",
                detail: reasonEx.Message,
                statusCode: StatusCodes.Status400BadRequest,
                type: "https://arbeitszeit.de/errors/audit-reason-required"
            ).ExecuteAsync(context);
            return;
        }

        context.Response.StatusCode = StatusCodes.Status500InternalServerError;
        await Results.Problem(
            title: "Interner Serverfehler",
            statusCode: StatusCodes.Status500InternalServerError
        ).ExecuteAsync(context);
    });
});

app.UseCors("FrontendPolicy");
app.UseAuthentication();
app.UseAuthorization();

// OpenAPI 3.1 endpoint (`/openapi/v1.json`)
app.MapOpenApi("/openapi/{documentName}.json");
if (app.Environment.IsDevelopment())
{
    app.MapScalarApiReference();
}

// Health & Readiness probes
app.MapGet("/health", () => Results.Ok(new { status = "ok" }))
   .WithName("HealthCheck")
   .WithTags("System")
   .AllowAnonymous();

app.MapGet("/health/ready", async (ArbeitsZeitDbContext db, CancellationToken ct) =>
{
    var canConnect = await db.Database.CanConnectAsync(ct);
    return canConnect
        ? Results.Ok(new { status = "ready", database = "connected" })
        : Results.Problem("Database unavailable", statusCode: StatusCodes.Status503ServiceUnavailable);
})
   .WithName("ReadinessCheck")
   .WithTags("System")
   .AllowAnonymous();

// Versioned /api/v1 group
var v1 = app.MapGroup("/api/v1");
v1.MapCoreV1Endpoints();
v1.MapGdprV1Endpoints();

app.Run();

public partial class Program;
