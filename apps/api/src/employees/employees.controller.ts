import { Controller, Get, Inject, NotFoundException, Param } from "@nestjs/common";
import type { Employee } from "@prisma/client";
import { PrismaService } from "../prisma/prisma.service";

@Controller("employees")
export class EmployeesController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  @Get()
  list(): Promise<Employee[]> {
    return this.prisma.employee.findMany();
  }

  @Get(":id")
  async getById(@Param("id") id: string): Promise<Employee> {
    const employee = await this.prisma.employee.findUnique({ where: { id } });
    if (!employee) {
      throw new NotFoundException("Employee not found");
    }
    return employee;
  }
}
