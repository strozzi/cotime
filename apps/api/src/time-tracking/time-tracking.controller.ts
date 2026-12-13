import { Body, Controller, Get, Inject, Param, Post, Query } from "@nestjs/common";
import { Roles } from "../auth/decorators";
import { TimeTrackingService } from "./time-tracking.service";

@Controller("time-entries")
export class TimeTrackingController {
  constructor(
    @Inject(TimeTrackingService) private readonly timeTrackingService: TimeTrackingService,
  ) {}

  @Get("active")
  getActive(@Query("employeeId") employeeId?: string) {
    return this.timeTrackingService.getActive(employeeId);
  }

  @Get("timesheet")
  getTimesheet(@Query("month") month?: string, @Query("employeeId") employeeId?: string) {
    return this.timeTrackingService.getTimesheet(month, employeeId);
  }

  @Post("clock-in")
  clockIn(@Body() body: unknown) {
    return this.timeTrackingService.clockIn(body);
  }

  @Post(":id/breaks/start")
  startBreak(@Param("id") id: string, @Body() body: unknown) {
    return this.timeTrackingService.startBreak(id, body);
  }

  @Post(":id/breaks/end")
  endBreak(@Param("id") id: string, @Body() body: unknown) {
    return this.timeTrackingService.endBreak(id, body);
  }

  @Post(":id/clock-out")
  clockOut(@Param("id") id: string, @Body() body: unknown) {
    return this.timeTrackingService.clockOut(id, body);
  }

  @Post(":id/correct")
  @Roles("MANAGER", "ADMIN")
  correct(@Param("id") id: string, @Body() body: unknown) {
    return this.timeTrackingService.correctTimeEntry(id, body);
  }
}
