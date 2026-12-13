/*
  Warnings:

  - You are about to drop the column `impersonatedBy` on the `sessions` table. All the data in the column will be lost.
  - You are about to drop the column `banExpires` on the `users` table. All the data in the column will be lost.
  - You are about to drop the column `banReason` on the `users` table. All the data in the column will be lost.
  - You are about to drop the column `banned` on the `users` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "sessions" DROP COLUMN "impersonatedBy";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "banExpires",
DROP COLUMN "banReason",
DROP COLUMN "banned";
