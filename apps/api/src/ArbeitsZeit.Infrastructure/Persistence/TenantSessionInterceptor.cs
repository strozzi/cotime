using System.Data.Common;
using ArbeitsZeit.Application.Abstractions;
using Microsoft.EntityFrameworkCore.Diagnostics;
using Npgsql;

namespace ArbeitsZeit.Infrastructure.Persistence;

/// <summary>
/// Binds PostgreSQL Row-Level Security (`app.current_practice_id`) automatically on every opened
/// connection and started transaction using the verified tenant ID from ITenantContext.
/// When no tenant ID is present, the setting is explicitly cleared so RLS fails closed (0 rows).
/// </summary>
public sealed class TenantSessionInterceptor(ITenantContext tenantContext) : DbConnectionInterceptor
{
    public override void ConnectionOpened(DbConnection connection, ConnectionEndEventData eventData)
    {
        ApplyTenantContext(connection);
        base.ConnectionOpened(connection, eventData);
    }

    public override async Task ConnectionOpenedAsync(
        DbConnection connection,
        ConnectionEndEventData eventData,
        CancellationToken cancellationToken = default)
    {
        await ApplyTenantContextAsync(connection, cancellationToken);
        await base.ConnectionOpenedAsync(connection, eventData, cancellationToken);
    }

    private void ApplyTenantContext(DbConnection connection)
    {
        if (connection is not NpgsqlConnection npgsql)
            return;

        using var cmd = npgsql.CreateCommand();
        cmd.CommandText = "SELECT set_config('app.current_practice_id', @practiceId, false);";
        cmd.Parameters.AddWithValue("practiceId", tenantContext.PracticeId?.ToString() ?? string.Empty);
        cmd.ExecuteNonQuery();
    }

    private async Task ApplyTenantContextAsync(DbConnection connection, CancellationToken cancellationToken)
    {
        if (connection is not NpgsqlConnection npgsql)
            return;

        await using var cmd = npgsql.CreateCommand();
        cmd.CommandText = "SELECT set_config('app.current_practice_id', @practiceId, false);";
        cmd.Parameters.AddWithValue("practiceId", tenantContext.PracticeId?.ToString() ?? string.Empty);
        await cmd.ExecuteNonQueryAsync(cancellationToken);
    }
}

/// <summary>
/// Ensures transaction-local RLS binding (`set_config(..., true)`) whenever EF Core begins a transaction,
/// preventing tenant context leakage across pooled connections.
/// </summary>
public sealed class TenantTransactionInterceptor(ITenantContext tenantContext) : DbTransactionInterceptor
{
    public override DbTransaction TransactionStarted(
        DbConnection connection,
        TransactionEndEventData eventData,
        DbTransaction result)
    {
        ApplyTransactionTenant(result);
        return base.TransactionStarted(connection, eventData, result);
    }

    public override async ValueTask<DbTransaction> TransactionStartedAsync(
        DbConnection connection,
        TransactionEndEventData eventData,
        DbTransaction result,
        CancellationToken cancellationToken = default)
    {
        await ApplyTransactionTenantAsync(result, cancellationToken);
        return await base.TransactionStartedAsync(connection, eventData, result, cancellationToken);
    }

    private void ApplyTransactionTenant(DbTransaction transaction)
    {
        if (transaction.Connection is not NpgsqlConnection npgsql)
            return;

        using var cmd = npgsql.CreateCommand();
        cmd.Transaction = transaction as NpgsqlTransaction;
        cmd.CommandText = "SELECT set_config('app.current_practice_id', @practiceId, true);";
        cmd.Parameters.AddWithValue("practiceId", tenantContext.PracticeId?.ToString() ?? string.Empty);
        cmd.ExecuteNonQuery();
    }

    private async Task ApplyTransactionTenantAsync(DbTransaction transaction, CancellationToken cancellationToken)
    {
        if (transaction.Connection is not NpgsqlConnection npgsql)
            return;

        await using var cmd = npgsql.CreateCommand();
        cmd.Transaction = transaction as NpgsqlTransaction;
        cmd.CommandText = "SELECT set_config('app.current_practice_id', @practiceId, true);";
        cmd.Parameters.AddWithValue("practiceId", tenantContext.PracticeId?.ToString() ?? string.Empty);
        await cmd.ExecuteNonQueryAsync(cancellationToken);
    }
}
