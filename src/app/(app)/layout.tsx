import { FamilyProvider } from "@/components/layout/family-provider";
import { MobileTabBar, MobileTopBar, Sidebar } from "@/components/layout/navigation";
import { getFamilyContext } from "@/lib/family/context";
import { toClientContext } from "@/lib/family/client-context";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const ctx = await getFamilyContext();

  return (
    <FamilyProvider value={toClientContext(ctx)}>
      <div className="flex min-h-dvh">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <MobileTopBar />
          <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-[calc(env(safe-area-inset-bottom)+88px)] pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-10">
            {children}
          </main>
        </div>
        <MobileTabBar />
      </div>
    </FamilyProvider>
  );
}
