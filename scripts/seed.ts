// scripts/seed.ts
// Seeds the RBAC simulator with two administrators, faculty, a student,
// sample student records, and sample course records.
// Run with: npm run seed

import { PrismaClient, Role } from "@prisma/client";
import { hashPassword } from "../src/lib/passwords.ts";

const db = new PrismaClient();

async function main() {
  console.log("Seeding RBAC simulator database...");

  // --- Users -------------------------------------------------------------
  // Preserve historical role values before Prisma reads the renamed enum.
  await db.$executeRawUnsafe("UPDATE User SET role = 'FACULTY' WHERE role = 'TEACHER'");
  await db.$executeRawUnsafe("UPDATE AuditLog SET role = 'FACULTY' WHERE role = 'TEACHER'");

  const users = [
    {
      username: "admin",
      password: "admin123",
      role: Role.ADMIN,
      name: "Alice Administrator",
    },
    {
      username: "admin2",
      password: "admin321",
      role: Role.ADMIN,
      name: "Second Administrator",
    },
    {
      username: "faculty",
      password: "faculty123",
      role: Role.FACULTY,
      name: "Prof. Tanvir Kumar",
    },
    {
      username: "student",
      password: "student123",
      role: Role.STUDENT,
      name: "Riya Sharma",
    },
  ];

  for (const user of users) {
    const passwordHash = await hashPassword(user.password);
    await db.user.upsert({
      where: { username: user.username },
      update: {
        passwordHash,
        role: user.role,
        name: user.name,
        status: "ACTIVE",
        mustChangePassword: false,
      },
      create: {
        username: user.username,
        passwordHash,
        role: user.role,
        name: user.name,
        status: "ACTIVE",
        mustChangePassword: false,
      },
    });
    console.log(`  user: ${user.username} (${user.role})`);
  }

  const legacyTeacher = await db.user.findUnique({ where: { username: "teacher" } });
  if (legacyTeacher) {
    await db.user.update({
      where: { username: "teacher" },
      data: { status: "DEACTIVATED", mustChangePassword: false },
    });
    console.log("  legacy user: teacher (deactivated)");
  }

  // --- Student records ---------------------------------------------------
  const students = [
    { rollNo: "CS21-001", name: "Riya Sharma",   course: "B.Tech CSE",  year: 3, grade: "A"  },
    { rollNo: "CS21-002", name: "Arjun Mehta",   course: "B.Tech CSE",  year: 3, grade: "A+" },
    { rollNo: "EC22-014", name: "Sana Iyer",     course: "B.Tech ECE",  year: 2, grade: "B+" },
    { rollNo: "ME20-031", name: "Devansh Rao",   course: "B.Tech MECH", year: 4, grade: "O"  },
    { rollNo: "CS23-045", name: "Kabir Nair",    course: "B.Tech CSE",  year: 1, grade: "B"  },
    { rollNo: "IT22-019", name: "Meera Pillai",  course: "B.Tech IT",   year: 2, grade: "A"  },
  ];
  for (const s of students) {
    await db.student.upsert({
      where: { rollNo: s.rollNo },
      update: {},
      create: s,
    });
  }
  console.log(`  students: ${students.length}`);

  // --- Course records ----------------------------------------------------
  const courses = [
    { code: "CS501", title: "Cryptography & Network Security", instructor: "Prof. Tanvir Kumar", credits: 4 },
    { code: "CS502", title: "Operating Systems",                instructor: "Dr. Anjali Verma",   credits: 4 },
    { code: "CS503", title: "Database Management Systems",      instructor: "Dr. Ramesh Iyer",    credits: 3 },
    { code: "EC410", title: "Digital Signal Processing",        instructor: "Prof. Sana Khan",    credits: 3 },
    { code: "MA201", title: "Probability & Statistics",         instructor: "Dr. Pooja Nair",     credits: 2 },
  ];
  for (const c of courses) {
    await db.course.upsert({
      where: { code: c.code },
      update: {},
      create: c,
    });
  }
  console.log(`  courses: ${courses.length}`);

  console.log("Seed complete.");
  console.log("Login credentials:");
  console.log("  admin   / admin123    (Administrator)");
  console.log("  admin2  / admin321    (Administrator)");
  console.log("  faculty / faculty123  (Faculty)");
  console.log("  student / student123  (Student)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
