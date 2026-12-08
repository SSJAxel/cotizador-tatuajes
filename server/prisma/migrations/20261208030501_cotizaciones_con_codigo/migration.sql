-- CreateTable
CREATE TABLE "Cotizacion" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "codigo" TEXT NOT NULL,
    "estilo" TEXT NOT NULL,
    "zona" TEXT NOT NULL,
    "tamanoCm" INTEGER NOT NULL,
    "varianteId" TEXT,
    "varianteNombre" TEXT,
    "horasEstimadas" DOUBLE PRECISION NOT NULL,
    "tarifaHoraria" DOUBLE PRECISION NOT NULL,
    "costoTiempo" DOUBLE PRECISION NOT NULL,
    "fijoPreparacion" DOUBLE PRECISION NOT NULL,
    "minimoEstudio" DOUBLE PRECISION NOT NULL,
    "aplicoMinimo" BOOLEAN NOT NULL,
    "escalaDerivada" BOOLEAN NOT NULL,
    "precioEstimado" DOUBLE PRECISION NOT NULL,
    "estadoFeedback" TEXT NOT NULL DEFAULT 'sin_revisar',
    "comentarioTatuador" TEXT,
    "revisadaAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Cotizacion_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Cotizacion_codigo_key" ON "Cotizacion"("codigo");

-- CreateIndex
CREATE INDEX "Cotizacion_tenantId_createdAt_idx" ON "Cotizacion"("tenantId", "createdAt");

-- AddForeignKey
ALTER TABLE "Cotizacion" ADD CONSTRAINT "Cotizacion_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;
