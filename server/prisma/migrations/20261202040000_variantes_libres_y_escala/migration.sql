-- DropIndex
DROP INDEX "TiempoEstiloZona_estiloTenantId_zona_key";

-- AlterTable
ALTER TABLE "TiempoEstiloZona" ADD COLUMN     "tamanoCm" INTEGER NOT NULL DEFAULT 10;

-- CreateTable
CREATE TABLE "VarianteEstilo" (
    "id" TEXT NOT NULL,
    "estiloTenantId" TEXT NOT NULL,
    "nombre" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "VarianteEstilo_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "TiempoVarianteZona" (
    "id" TEXT NOT NULL,
    "varianteId" TEXT NOT NULL,
    "zona" TEXT NOT NULL,
    "tamanoCm" INTEGER NOT NULL DEFAULT 10,
    "minutos" INTEGER NOT NULL,

    CONSTRAINT "TiempoVarianteZona_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "VarianteEstilo_estiloTenantId_nombre_key" ON "VarianteEstilo"("estiloTenantId", "nombre");

-- CreateIndex
CREATE UNIQUE INDEX "TiempoVarianteZona_varianteId_zona_tamanoCm_key" ON "TiempoVarianteZona"("varianteId", "zona", "tamanoCm");

-- CreateIndex
CREATE UNIQUE INDEX "TiempoEstiloZona_estiloTenantId_zona_tamanoCm_key" ON "TiempoEstiloZona"("estiloTenantId", "zona", "tamanoCm");

-- AddForeignKey
ALTER TABLE "VarianteEstilo" ADD CONSTRAINT "VarianteEstilo_estiloTenantId_fkey" FOREIGN KEY ("estiloTenantId") REFERENCES "EstiloTenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "TiempoVarianteZona" ADD CONSTRAINT "TiempoVarianteZona_varianteId_fkey" FOREIGN KEY ("varianteId") REFERENCES "VarianteEstilo"("id") ON DELETE CASCADE ON UPDATE CASCADE;
