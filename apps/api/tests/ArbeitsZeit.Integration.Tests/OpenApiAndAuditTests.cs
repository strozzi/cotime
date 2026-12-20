using System.Text.Json;
using ArbeitsZeit.Api.Contracts;
using ArbeitsZeit.Application.Abstractions;
using ArbeitsZeit.Infrastructure.Persistence;
using ArbeitsZeit.Infrastructure.Services;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Xunit;

namespace ArbeitsZeit.Integration.Tests;

public sealed class OpenApiAndAuditTests(WebApplicationFactory<Program> factory)
    : IClassFixture<WebApplicationFactory<Program>>
{
    [Fact]
    public async Task HealthEndpoint_ReturnsOk()
    {
        var client = factory.CreateClient();
        var response = await client.GetAsync("/health");
        response.EnsureSuccessStatusCode();
    }

    [Fact]
    public async Task OpenApiV1Json_ContainsAllCoreV1Paths()
    {
        var client = factory.CreateClient();
        var response = await client.GetAsync("/openapi/v1.json");
        response.EnsureSuccessStatusCode();

        var json = await response.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(json);
        var version = doc.RootElement.GetProperty("openapi").GetString();

        Assert.NotNull(version);
        Assert.StartsWith("3.", version);

        var paths = doc.RootElement.GetProperty("paths");
        string[] expected =
        [
            "/health",
            "/health/ready",
            "/api/v1/me",
            "/api/v1/dashboard/today",
            "/api/v1/employees",
            "/api/v1/employees/{id}",
            "/api/v1/schedules/week",
            "/api/v1/schedules/assignments",
            "/api/v1/schedules/week/{isoWeek}/publish",
            "/api/v1/employees/{id}/leave-balance",
            "/api/v1/employees/{id}/leave-entitlement",
            "/api/v1/leave-requests",
            "/api/v1/leave-requests/{id}/decision",
            "/api/v1/absences/eau",
            "/api/v1/gdpr/avv",
            "/api/v1/gdpr/employees/{id}/export",
            "/api/v1/gdpr/employees/{id}/erase",
            "/api/v1/audit-logs"
        ];
        foreach (var path in expected)
        {
            Assert.True(paths.TryGetProperty(path, out _), $"Missing OpenAPI path: {path}");
        }

        // Optional snapshot export when EXPORT_OPENAPI_PATH is set
        var exportPath = Environment.GetEnvironmentVariable("EXPORT_OPENAPI_PATH");
        if (!string.IsNullOrWhiteSpace(exportPath))
        {
            var dir = Path.GetDirectoryName(exportPath);
            if (!string.IsNullOrWhiteSpace(dir)) Directory.CreateDirectory(dir);
            await File.WriteAllTextAsync(exportPath, json);
        }
    }

    [Fact]
    public async Task DsgvoEndpoints_RejectUnauthenticatedRequests()
    {
        var client = factory.CreateClient();
        var avv = await client.GetAsync("/api/v1/gdpr/avv");
        var logs = await client.GetAsync("/api/v1/audit-logs");
        Assert.Equal(System.Net.HttpStatusCode.Unauthorized, avv.StatusCode);
        Assert.Equal(System.Net.HttpStatusCode.Unauthorized, logs.StatusCode);
    }

    [Fact]
    public void EauRequest_RejectsDiagnosisFields_DsgvoGuardrail()
    {
        const string payloadWithDiagnosis = """
        {
            "startDate": "2026-06-10",
            "endDate": "2026-06-12",
            "eauStatus": "reported",
            "diagnosis": "J06.9"
        }
        """;

        Assert.Throws<JsonException>(() =>
            JsonSerializer.Deserialize<CreateEauAbsenceRequest>(payloadWithDiagnosis, new JsonSerializerOptions(JsonSerializerDefaults.Web)));

        const string cleanPayload = """
        {
            "startDate": "2026-06-10",
            "endDate": "2026-06-12",
            "eauStatus": "reported",
            "managerNotified": true
        }
        """;
        var parsed = JsonSerializer.Deserialize<CreateEauAbsenceRequest>(cleanPayload, new JsonSerializerOptions(JsonSerializerDefaults.Web));
        Assert.NotNull(parsed);
        Assert.Equal("reported", parsed.EauStatus);
    }

    [Fact]
    public async Task AuditLogService_RejectsMissingReason_WhenRequired()
    {
        var options = new DbContextOptionsBuilder<ArbeitsZeitDbContext>()
            .UseNpgsql("Host=localhost;Database=unused;Username=unused;Password=unused")
            .Options;
        await using var db = new ArbeitsZeitDbContext(options);
        var tenant = new FakeTenantContext(Guid.Parse("11111111-1111-1111-1111-111111111111"));
        var service = new AuditLogService(db, tenant);

        await Assert.ThrowsAsync<AuditReasonRequiredException>(() =>
            service.WriteAsync(new AuditLogWriteRequest(
                EntityType: "leave_request",
                EntityId: Guid.NewGuid(),
                Action: "approved",
                Reason: "   ",
                RequireReason: true)));
    }

    [Fact]
    public async Task PostgresRls_IsolatesTenants_WithoutManualWhereClause()
    {
        var connStr = Environment.GetEnvironmentVariable("ARBEITSZEIT_TEST_DB");
        if (string.IsNullOrWhiteSpace(connStr))
            return;

        // 1. Unset tenant context -> 0 rows (fail-closed)
        await using (var dbNoCtx = CreateDb(connStr, null))
        {
            Assert.Equal(0, await dbNoCtx.Practices.CountAsync());
            Assert.Equal(0, await dbNoCtx.Employees.CountAsync());
        }

        // 2. Seeded NRW practice context -> 1 practice, 3 demo employees
        var nrwPracticeId = Guid.Parse("11111111-1111-1111-1111-111111111111");
        await using (var dbNrw = CreateDb(connStr, nrwPracticeId))
        {
            var practices = await dbNrw.Practices.ToListAsync();
            Assert.Single(practices);
            Assert.Equal("Praxis am Lindenpark", practices[0].Name);
            Assert.Equal(3, await dbNrw.Employees.CountAsync());
            Assert.Equal(5, await dbNrw.EmployeeTypes.CountAsync());
        }

        // 3. Unknown tenant context -> 0 rows even without WHERE practice_id
        var otherPracticeId = Guid.Parse("99999999-9999-9999-9999-999999999999");
        await using (var dbOther = CreateDb(connStr, otherPracticeId))
        {
            Assert.Equal(0, await dbOther.Practices.CountAsync());
            Assert.Equal(0, await dbOther.Employees.CountAsync());
        }
    }

    private static ArbeitsZeitDbContext CreateDb(string connectionString, Guid? practiceId)
    {
        var tenant = new FakeTenantContext(practiceId);
        var options = new DbContextOptionsBuilder<ArbeitsZeitDbContext>()
            .UseNpgsql(connectionString)
            .AddInterceptors(
                new TenantSessionInterceptor(tenant),
                new TenantTransactionInterceptor(tenant))
            .Options;
        return new ArbeitsZeitDbContext(options);
    }

    private sealed class FakeTenantContext(Guid? practiceId) : ITenantContext
    {
        public Guid? PracticeId { get; } = practiceId;
        public Guid? ActorEmployeeId => null;
        public string? Subject => "test-sub";
        public string ActorDisplayName => "Test Runner";
        public string? Role => "praxisleitung";
        public bool IsAuthenticated => PracticeId.HasValue;
    }
}
