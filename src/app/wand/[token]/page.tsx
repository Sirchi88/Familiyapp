import type { Metadata, Viewport } from "next";
import { loadDisplay } from "@/features/display/data";
import { WallDisplay } from "@/features/display/wall-display";

export const metadata: Metadata = {
  title: "Wanddisplay",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "Familie", statusBarStyle: "black-translucent" },
};

export const viewport: Viewport = { themeColor: "#0b0c0f" };

export default async function WandPage({ params }: PageProps<"/wand/[token]">) {
  const { token } = await params;
  let data;
  try {
    data = await loadDisplay(token);
  } catch (e) {
    console.error("[wand]", e instanceof Error ? e.message : e);
    return (
      <Message title="Gerade keine Verbindung">
        Die Daten konnten nicht geladen werden. Die Seite versucht es automatisch erneut.
        <meta httpEquiv="refresh" content="60" />
      </Message>
    );
  }
  if (!data) {
    return <Message title="Link ungültig">Dieser Display-Link wurde widerrufen oder ist falsch. Bitte in Family Hub unter Einstellungen → Verbindungen einen neuen erstellen.</Message>;
  }
  return <WallDisplay data={data} />;
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <main className="grid min-h-dvh place-items-center bg-[#0b0c0f] p-8 text-center text-white">
      <div className="max-w-md">
        <h1 className="text-3xl font-semibold">{title}</h1>
        <p className="mt-3 text-lg text-white/65">{children}</p>
      </div>
    </main>
  );
}
