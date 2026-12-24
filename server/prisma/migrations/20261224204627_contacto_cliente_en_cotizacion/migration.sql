-- AlterTable
ALTER TABLE "Cotizacion" ADD COLUMN     "clienteEmail" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "clienteInstagram" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "clienteNombre" TEXT NOT NULL DEFAULT '',
ADD COLUMN     "clienteTelefono" TEXT NOT NULL DEFAULT '';
