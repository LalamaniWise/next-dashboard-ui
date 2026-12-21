// Test data for the end-to-end tests: run after the migrations, against the
// throwaway database in TURSO_DATABASE_URL (file:./e2e.db in CI). Never point
// this at the real database.
import { createClient } from "@libsql/client";
import bcrypt from "bcryptjs";

const url = process.env.TURSO_DATABASE_URL;
if (!url?.startsWith("file:")) {
  console.error("e2e/seed.mjs only runs against a local file database.");
  process.exit(1);
}
const db = createClient({ url });
const now = new Date().toISOString();
const hash = bcrypt.hashSync("password123", 10);
const run = (sql, args = []) => db.execute({ sql, args });

await run("INSERT OR IGNORE INTO Setting (id, schoolName, academicYear, registrationFee, brandColor) VALUES (1, 'CMS Test Academy', '2027', 30000, '#4f46e5')");
for (const [id, role] of [["admin1", "admin"], ["teacher1", "teacher"], ["student1", "student"], ["parent1", "parent"]]) {
  await run(
    "INSERT INTO User (id, username, password, role, createdAt, mustChangePassword, passwordChangedAt, twoFactorEnabled, approved) VALUES (?, ?, ?, ?, ?, 0, ?, 0, 1)",
    [id, id, hash, role, now, now]
  );
}
await run("INSERT INTO Admin (id, username) VALUES ('admin1', 'admin1')");
await run("INSERT INTO Teacher (id, username, name, surname, address, bloodType, sex, birthday, createdAt) VALUES ('teacher1', 'teacher1', 'Nomvula', 'Khumalo', 'Pretoria', '', 'FEMALE', ?, ?)", ["1990-05-03T00:00:00.000Z", now]);
await run("INSERT INTO Parent (id, username, name, surname, phone, address, createdAt) VALUES ('parent1', 'parent1', 'Thabo', 'Dlamini', '0820000001', 'Pretoria', ?)", [now]);
const grade = (await run("SELECT id FROM Grade WHERE level = 10")).rows[0].id;
await run("INSERT INTO Class (id, name, capacity, supervisorId, gradeId) VALUES (1, '10A', 30, 'teacher1', ?)", [grade]);
let maths = (await run("SELECT id FROM Subject WHERE name = 'Mathematics'")).rows[0]?.id;
if (!maths) {
  maths = Number((await run("INSERT INTO Subject (name) VALUES ('Mathematics')")).lastInsertRowid);
  await run("INSERT INTO _GradeToSubject (A, B) VALUES (?, ?)", [grade, maths]);
}
await run(
  "INSERT INTO Student (id, username, name, surname, address, bloodType, sex, birthday, createdAt, studentNumber, fullAccess, classId, gradeId, parentId) VALUES ('student1', 'student1', 'Lerato', 'Dlamini', 'Pretoria', '', 'FEMALE', ?, ?, 'CMS2027001', 0, 1, ?, 'parent1')",
  [ "2011-04-12T00:00:00.000Z", now, grade ]
);
await run("INSERT INTO StudentSubject (studentId, subjectId, format, extraSessions) VALUES ('student1', ?, 'ONLINE', 0)", [maths]);
console.log("e2e data ready");
