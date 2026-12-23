-- Add optional unique staff_code for staff ID login (e.g. "admin")
ALTER TABLE "users" ADD COLUMN "staff_code" TEXT;
CREATE UNIQUE INDEX "users_staff_code_key" ON "users"("staff_code");
