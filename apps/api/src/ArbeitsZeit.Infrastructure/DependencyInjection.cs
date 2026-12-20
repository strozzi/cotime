using ArbeitsZeit.Application.Abstractions;
using ArbeitsZeit.Infrastructure.Persistence;
using ArbeitsZeit.Infrastructure.Services;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace ArbeitsZeit.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddArbeitsZeitInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("ArbeitsZeit")
            ?? configuration["DATABASE_URL"]
            ?? throw new InvalidOperationException(
                "Database connection string missing. Configure ConnectionStrings:ArbeitsZeit or DATABASE_URL.");

        services.AddScoped<TenantSessionInterceptor>();
        services.AddScoped<TenantTransactionInterceptor>();

        services.AddDbContext<ArbeitsZeitDbContext>((sp, options) =>
        {
            options.UseNpgsql(connectionString, npgsql =>
            {
                npgsql.EnableRetryOnFailure(maxRetryCount: 3);
            });
            options.AddInterceptors(
                sp.GetRequiredService<TenantSessionInterceptor>(),
                sp.GetRequiredService<TenantTransactionInterceptor>());
        });

        services.AddScoped<IAuditLogService, AuditLogService>();

        return services;
    }
}
