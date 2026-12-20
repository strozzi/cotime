namespace ArbeitsZeit.Application.Auth;

/// <summary>
/// Canonical tenant-scoped practice roles matching PostgreSQL `employees.role` check constraint
/// and Keycloak realm role claims.
/// </summary>
public static class PracticeRoles
{
    public const string Praxisleitung = "praxisleitung";
    public const string Teamleitung = "teamleitung";
    public const string Mitarbeiterin = "mitarbeiterin";

    public static readonly IReadOnlySet<string> All = new HashSet<string>(StringComparer.Ordinal)
    {
        Praxisleitung,
        Teamleitung,
        Mitarbeiterin
    };
}

public static class AuthorizationPolicies
{
    public const string PraxisleitungOnly = "PraxisleitungOnly";
    public const string ManagerOrAbove = "ManagerOrAbove";
    public const string PracticeMember = "PracticeMember";
}
