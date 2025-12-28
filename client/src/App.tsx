import { Switch, Route } from "wouter";
import { queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { ThemeToggle } from "@/components/theme-toggle";
import { ProfileProvider } from "@/lib/profile-context";
import CompanyInfo from "@/pages/company-info";
import Team from "@/pages/team";
import Portfolio from "@/pages/portfolio";
import ReferenceHub from "@/pages/reference-hub";
import ProfileGPT from "@/pages/profile-gpt";
import KnowledgeGraph from "@/pages/knowledge-graph";
import BidAssistant from "@/pages/bid-assistant";
import BrochurePreview from "@/pages/brochure-preview";
import AISettings from "@/pages/settings";
import NotFound from "@/pages/not-found";

function Router() {
  return (
    <Switch>
      <Route path="/" component={CompanyInfo} />
      <Route path="/team" component={Team} />
      <Route path="/portfolio" component={Portfolio} />
      <Route path="/references" component={ReferenceHub} />
      <Route path="/tools/profile-gpt" component={ProfileGPT} />
      <Route path="/tools/knowledge-graph" component={KnowledgeGraph} />
      <Route path="/tools/bid-assistant" component={BidAssistant} />
      <Route path="/brochure" component={BrochurePreview} />
      <Route path="/settings" component={AISettings} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const sidebarStyle = {
    "--sidebar-width": "16rem",
    "--sidebar-width-icon": "3rem",
  };

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider>
        <ProfileProvider>
          <SidebarProvider style={sidebarStyle as React.CSSProperties}>
            <div className="flex h-screen w-full">
              <AppSidebar />
              <div className="flex flex-col flex-1 overflow-hidden">
                <header className="flex h-14 items-center justify-between gap-4 border-b border-border px-4 bg-background">
                  <SidebarTrigger data-testid="button-sidebar-toggle" />
                  <ThemeToggle />
                </header>
                <main className="flex-1 overflow-hidden">
                  <Router />
                </main>
              </div>
            </div>
          </SidebarProvider>
          <Toaster />
        </ProfileProvider>
      </TooltipProvider>
    </QueryClientProvider>
  );
}

export default App;
