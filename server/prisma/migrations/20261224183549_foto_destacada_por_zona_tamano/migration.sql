/*
  Warnings:

  - You are about to drop the column `fotoDestacadaId` on the `EstiloTenant` table. All the data in the column will be lost.

*/
-- AlterTable
ALTER TABLE "EstiloTenant" DROP COLUMN "fotoDestacadaId",
ADD COLUMN     "fotoDestacadaTamanoCm" INTEGER,
ADD COLUMN     "fotoDestacadaZona" TEXT;
