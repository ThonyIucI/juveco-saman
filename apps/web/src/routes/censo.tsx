import { Button } from "@juveco/ui/components/button";
import { createFileRoute } from "@tanstack/react-router";
import { CircleCheck } from "lucide-react";
import { useState } from "react";

import CensusForm from "@/modules/census/components/census-form";
import CensusHelpButton from "@/modules/census/components/census-help-button";
import SiteFooter from "@/modules/public/components/site-footer";
import SiteNavbar from "@/modules/public/components/site-navbar";

export const Route = createFileRoute("/censo")({
  component: CensusPage,
});

/**
 * Empadronamiento público: cualquiera registra una vivienda con su gente, sin cuenta. El título
 * y la explicación viven en la portada del formulario (paso del barrio), no arriba de cada paso.
 * Al enviar, una pantalla de gracias con «Registrar otra vivienda» (para voluntarios que van casa
 * por casa); la `key` vuelve a montar el formulario en blanco.
 */
function CensusPage() {
  const [isSent, setIsSent] = useState(false);
  const [formKey, setFormKey] = useState(0);

  const startAgain = () => {
    setIsSent(false);
    setFormKey((current) => current + 1);
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex min-h-svh flex-col overflow-x-clip bg-background">
      <SiteNavbar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pt-4 pb-24 md:px-6 md:pt-8">
        {isSent ? (
          <div className="flex flex-col items-center rounded-sm border border-border bg-card px-6 py-10 text-center">
            <CircleCheck aria-hidden className="size-12 text-success" />
            <h1 className="mt-3 font-heading text-xl font-semibold text-foreground">¡Gracias! Recibimos el registro</h1>
            <p className="mt-2 max-w-md text-sm text-muted-foreground">
              Un miembro de la junta lo revisará y, si falta algo, te llamará al celular que dejaste.
            </p>
            <Button type="button" className="mt-6" onClick={startAgain}>
              Registrar otra vivienda
            </Button>
          </div>
        ) : (
          <CensusForm key={formKey} onSent={() => setIsSent(true)} />
        )}
      </main>
      <SiteFooter />
      <CensusHelpButton />
    </div>
  );
}
