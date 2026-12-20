using ArbeitsZeit.Infrastructure.Persistence.Entities;
using Microsoft.EntityFrameworkCore;

namespace ArbeitsZeit.Infrastructure.Persistence;

/// <summary>
/// Maps explicitly onto the canonical PostgreSQL 16+ schema defined in `database/001_create_schema.sql`.
/// Schema ownership remains in SQL — never run destructive EF migrations that drop RLS policies or triggers.
/// </summary>
public sealed class ArbeitsZeitDbContext(DbContextOptions<ArbeitsZeitDbContext> options) : DbContext(options)
{
    public DbSet<Practice> Practices => Set<Practice>();
    public DbSet<EmployeeType> EmployeeTypes => Set<EmployeeType>();
    public DbSet<Employee> Employees => Set<Employee>();
    public DbSet<ShiftTemplate> ShiftTemplates => Set<ShiftTemplate>();
    public DbSet<ShiftAssignment> ShiftAssignments => Set<ShiftAssignment>();
    public DbSet<LeaveEntitlement> LeaveEntitlements => Set<LeaveEntitlement>();
    public DbSet<LeaveRequest> LeaveRequests => Set<LeaveRequest>();
    public DbSet<EauAbsence> EauAbsences => Set<EauAbsence>();
    public DbSet<PublicHoliday> PublicHolidays => Set<PublicHoliday>();
    public DbSet<GdprRequest> GdprRequests => Set<GdprRequest>();
    public DbSet<AuditLog> AuditLogs => Set<AuditLog>();
    public DbSet<EmployeeLeaveBalanceView> EmployeeLeaveBalances => Set<EmployeeLeaveBalanceView>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        modelBuilder.Entity<Practice>(b =>
        {
            b.ToTable("practices");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.Name).HasColumnName("name").IsRequired();
            b.Property(x => x.BundeslandCode).HasColumnName("bundesland_code").HasMaxLength(2).IsRequired();
            b.Property(x => x.Timezone).HasColumnName("timezone").IsRequired();
            b.Property(x => x.MinDailyStaffing).HasColumnName("min_daily_staffing");
            b.Property(x => x.AvvAcceptedAtUtc).HasColumnName("avv_accepted_at_utc");
            b.Property(x => x.AvvVersion).HasColumnName("avv_version");
            b.Property(x => x.Status).HasColumnName("status").IsRequired();
            b.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc").ValueGeneratedOnAddOrUpdate();
        });

        modelBuilder.Entity<EmployeeType>(b =>
        {
            b.ToTable("employee_types");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.Code).HasColumnName("code").IsRequired();
            b.Property(x => x.DisplayName).HasColumnName("display_name").IsRequired();
            b.Property(x => x.DefaultWeeklyHours).HasColumnName("default_weekly_hours").HasPrecision(4, 2);
            b.Property(x => x.DefaultAnnualVacation).HasColumnName("default_annual_vacation").HasPrecision(4, 1);
            b.Property(x => x.MonthlyEurCap).HasColumnName("monthly_eur_cap").HasPrecision(8, 2);
            b.Property(x => x.IsMinorJarbSchg).HasColumnName("is_minor_jarbschg");
            b.Property(x => x.BerufsschuleCredit).HasColumnName("berufsschule_credit");
            b.Property(x => x.NotdienstEligible).HasColumnName("notdienst_eligible");
            b.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc").ValueGeneratedOnAddOrUpdate();
        });

        modelBuilder.Entity<Employee>(b =>
        {
            b.ToTable("employees");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.ExternalAuthSub).HasColumnName("external_auth_sub");
            b.Property(x => x.EmployeeTypeId).HasColumnName("employee_type_id");
            b.Property(x => x.Role).HasColumnName("role").IsRequired();
            b.Property(x => x.FirstName).HasColumnName("first_name").IsRequired();
            b.Property(x => x.LastName).HasColumnName("last_name").IsRequired();
            b.Property(x => x.Email).HasColumnName("email").IsRequired();
            b.Property(x => x.TeamTag).HasColumnName("team_tag");
            b.Property(x => x.WeeklyTargetHours).HasColumnName("weekly_target_hours").HasPrecision(4, 2);
            b.Property(x => x.WorkdaysPerWeek).HasColumnName("workdays_per_week").HasPrecision(2, 1);
            b.Property(x => x.IsUnder18).HasColumnName("is_under_18");
            b.Property(x => x.EmploymentStartDate).HasColumnName("employment_start_date");
            b.Property(x => x.EmploymentEndDate).HasColumnName("employment_end_date");
            b.Property(x => x.RetentionDeleteAfter).HasColumnName("retention_delete_after");
            b.Property(x => x.IsActive).HasColumnName("is_active");
            b.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc").ValueGeneratedOnAddOrUpdate();
        });

        modelBuilder.Entity<ShiftTemplate>(b =>
        {
            b.ToTable("shift_templates");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.Name).HasColumnName("name").IsRequired();
            b.Property(x => x.ColorToken).HasColumnName("color_token").IsRequired();
            b.Property(x => x.StartTimeLocal).HasColumnName("start_time_local");
            b.Property(x => x.EndTimeLocal).HasColumnName("end_time_local");
            b.Property(x => x.PlannedBreakMins).HasColumnName("planned_break_mins");
            b.Property(x => x.CountsAsStaffed).HasColumnName("counts_as_staffed");
            b.Property(x => x.IsActive).HasColumnName("is_active");
            b.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc").ValueGeneratedOnAddOrUpdate();
        });

        modelBuilder.Entity<ShiftAssignment>(b =>
        {
            b.ToTable("shift_assignments");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.EmployeeId).HasColumnName("employee_id");
            b.Property(x => x.ShiftDate).HasColumnName("shift_date");
            b.Property(x => x.ShiftTemplateId).HasColumnName("shift_template_id");
            b.Property(x => x.StartUtc).HasColumnName("start_utc");
            b.Property(x => x.EndUtc).HasColumnName("end_utc");
            b.Property(x => x.PlannedBreakMins).HasColumnName("planned_break_mins");
            b.Property(x => x.Status).HasColumnName("status").IsRequired();
            b.Property(x => x.PublishedAtUtc).HasColumnName("published_at_utc");
            b.Property(x => x.PublishedById).HasColumnName("published_by_id");
            b.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc").ValueGeneratedOnAddOrUpdate();
        });

        modelBuilder.Entity<LeaveEntitlement>(b =>
        {
            b.ToTable("leave_entitlements");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.EmployeeId).HasColumnName("employee_id");
            b.Property(x => x.CalendarYear).HasColumnName("calendar_year");
            b.Property(x => x.AnnualDays).HasColumnName("annual_days").HasPrecision(4, 1);
            b.Property(x => x.CarryOverDays).HasColumnName("carry_over_days").HasPrecision(4, 1);
            b.Property(x => x.CarryOverExpiresOn).HasColumnName("carry_over_expires_on");
            b.Property(x => x.ProratePartTime).HasColumnName("prorate_part_time");
            b.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc").ValueGeneratedOnAddOrUpdate();
        });

        modelBuilder.Entity<LeaveRequest>(b =>
        {
            b.ToTable("leave_requests");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.EmployeeId).HasColumnName("employee_id");
            b.Property(x => x.StartDate).HasColumnName("start_date");
            b.Property(x => x.EndDate).HasColumnName("end_date");
            b.Property(x => x.CalculatedWorkdays).HasColumnName("calculated_workdays").HasPrecision(4, 1);
            b.Property(x => x.Label).HasColumnName("label");
            b.Property(x => x.Status).HasColumnName("status").IsRequired();
            b.Property(x => x.DecidedById).HasColumnName("decided_by_id");
            b.Property(x => x.DecidedAtUtc).HasColumnName("decided_at_utc");
            b.Property(x => x.DecisionReason).HasColumnName("decision_reason");
            b.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc").ValueGeneratedOnAddOrUpdate();
        });

        modelBuilder.Entity<EauAbsence>(b =>
        {
            b.ToTable("eau_absences");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.EmployeeId).HasColumnName("employee_id");
            b.Property(x => x.StartDate).HasColumnName("start_date");
            b.Property(x => x.EndDate).HasColumnName("end_date");
            b.Property(x => x.EauStatus).HasColumnName("eau_status").IsRequired();
            b.Property(x => x.ManagerNotified).HasColumnName("manager_notified");
            b.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc").ValueGeneratedOnAddOrUpdate();
        });

        modelBuilder.Entity<PublicHoliday>(b =>
        {
            b.ToTable("public_holidays");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.HolidayDate).HasColumnName("holiday_date");
            b.Property(x => x.Name).HasColumnName("name").IsRequired();
            b.Property(x => x.DayWeight).HasColumnName("day_weight").HasPrecision(2, 1);
            b.Property(x => x.IsStatutory).HasColumnName("is_statutory");
            b.Property(x => x.BundeslandCode).HasColumnName("bundesland_code").HasMaxLength(2).IsRequired();
            b.Property(x => x.CreatedAtUtc).HasColumnName("created_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.UpdatedAtUtc).HasColumnName("updated_at_utc").ValueGeneratedOnAddOrUpdate();
        });

        modelBuilder.Entity<GdprRequest>(b =>
        {
            b.ToTable("gdpr_requests");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.TargetEmployeeId).HasColumnName("target_employee_id");
            b.Property(x => x.RequestedById).HasColumnName("requested_by_id");
            b.Property(x => x.RequestType).HasColumnName("request_type").IsRequired();
            b.Property(x => x.Status).HasColumnName("status").IsRequired();
            b.Property(x => x.Reason).HasColumnName("reason");
            b.Property(x => x.RequestedAtUtc).HasColumnName("requested_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.CompletedAtUtc).HasColumnName("completed_at_utc");
        });

        modelBuilder.Entity<AuditLog>(b =>
        {
            b.ToTable("audit_logs");
            b.HasKey(x => x.Id);
            b.Property(x => x.Id).HasColumnName("id").HasDefaultValueSql("gen_random_uuid()");
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.OccurredAtUtc).HasColumnName("occurred_at_utc").ValueGeneratedOnAdd();
            b.Property(x => x.ActorEmployeeId).HasColumnName("actor_employee_id");
            b.Property(x => x.ActorDisplayName).HasColumnName("actor_display_name").IsRequired();
            b.Property(x => x.EntityType).HasColumnName("entity_type").IsRequired();
            b.Property(x => x.EntityId).HasColumnName("entity_id");
            b.Property(x => x.Action).HasColumnName("action").IsRequired();
            b.Property(x => x.Reason).HasColumnName("reason");
            b.Property(x => x.BeforeJson).HasColumnName("before_json").HasColumnType("jsonb");
            b.Property(x => x.AfterJson).HasColumnName("after_json").HasColumnType("jsonb").IsRequired();
        });

        modelBuilder.Entity<EmployeeLeaveBalanceView>(b =>
        {
            b.ToView("v_employee_leave_balance");
            b.HasNoKey();
            b.Property(x => x.PracticeId).HasColumnName("practice_id");
            b.Property(x => x.EmployeeId).HasColumnName("employee_id");
            b.Property(x => x.CalendarYear).HasColumnName("calendar_year");
            b.Property(x => x.AnnualDays).HasColumnName("annual_days").HasPrecision(4, 1);
            b.Property(x => x.CarryOverDays).HasColumnName("carry_over_days").HasPrecision(4, 1);
            b.Property(x => x.CarryOverExpiresOn).HasColumnName("carry_over_expires_on");
            b.Property(x => x.TakenDays).HasColumnName("taken_days").HasPrecision(5, 1);
            b.Property(x => x.PlannedDays).HasColumnName("planned_days").HasPrecision(5, 1);
            b.Property(x => x.RemainingDays).HasColumnName("remaining_days").HasPrecision(5, 1);
        });
    }
}
