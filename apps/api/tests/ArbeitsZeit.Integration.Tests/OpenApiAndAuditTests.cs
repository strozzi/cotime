using System.Text.Json;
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
    public async Task OpenApiV1Json_ReturnsValidOpenApi31Document()
    {
        var client = factory.CreateClient();
        var response = await client.GetAsync("/openapi/v1.json");
        response.EnsureSuccessStatusCode();

        var json = await response.Content.ReadAsStringAsync();
        using var doc = JsonDocument.Parse(json);
        var version = doc.RootElement.GetProperty("openapi").GetString();

        Assert.NotNull(version);
        Assert.StartsWith("3.", version);
        Assert.True(doc.RootElement.GetProperty("paths").TryGetProperty("/api/v1/me", out _));
        Assert.True(doc.RootElement.GetProperty("paths").TryGetProperty("/health", out _));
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
        {
            // Skip live DB test when ARBEITSZEIT_TEST_DB is not provided.
            return;
        }

        // 1. Unset tenant context -> 0 rows (fail-closed)
        await using (var dbNoCtx = CreateDb(connStr, null))
        {
            var count = await dbNoCtx.Practices.CountAsync();
            Assert.Equal(0, count);
        }

        // 2. Seeded NRW practice context -> 1 row (Praxis am Lindenpark)
        var nrwPracticeId = Guid.Parse("11111111-1111-1111-1111-111111111111");
        await using (var dbNrw = CreateDb(connStr, nrwPracticeId))
        {
            var practices = await dbNrw.Practices.ToListAsync();
            Assert.Single(practices);
            Assert.Equal("Praxis am Lindenpark", practices[0].Name);
            Assert.Equal(5, await dbNrw.EmployeeTypes.CountAsync());
        }

        // 3. Different unknown tenant context -> 0 rows even without WHERE practice_id
        var otherPracticeId = Guid.Parse("99999999-9999-9999-9999-999999999999");
        await using (var dbOther = CreateDb(connStr, otherPracticeId))
        {
            Assert.Equal(0, await dbOther.Practices.CountAsync());
            Assert.Equal(0, await dbOther.EmployeeTypes.CountAsync());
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
