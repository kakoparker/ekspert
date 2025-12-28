import { useProfile } from "@/lib/profile-context";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import {
  FileText,
  Printer,
  Download,
  Palette,
  Eye,
  Building2,
  Users,
  Briefcase,
  MapPin,
  Mail,
  Phone,
  Globe,
  CheckCircle2,
  Loader2,
} from "lucide-react";
import { useToast } from "@/hooks/use-toast";

export default function BrochurePreview() {
  const { profile, updateProfile, isLoading, isPending } = useProfile();
  const { toast } = useToast();

  const handleColorChange = (key: keyof typeof profile.branding, value: string) => {
    updateProfile({
      branding: {
        ...profile.branding,
        [key]: value,
      },
    });
  };

  const handlePrint = () => {
    window.print();
  };

  const colorInputs = [
    { key: "primary" as const, label: "Primary Color", description: "Main brand color" },
    { key: "secondary" as const, label: "Secondary Color", description: "Accent color" },
    { key: "text" as const, label: "Text Color", description: "Body text color" },
    { key: "background" as const, label: "Background", description: "Page background" },
  ];

  const hasContent = profile.name || profile.description || profile.team.length > 0 || profile.portfolio.length > 0;

  if (isLoading) {
    return (
      <div className="h-full flex flex-col lg:flex-row">
        <div className="lg:w-80 border-b lg:border-b-0 lg:border-r border-border bg-muted/30 p-6">
          <Skeleton className="h-8 w-48 mb-4" />
          <Skeleton className="h-4 w-64 mb-6" />
          <div className="space-y-4">
            {[1, 2, 3, 4].map((i) => (
              <Skeleton key={i} className="h-12 w-full" />
            ))}
          </div>
        </div>
        <div className="flex-1 p-8">
          <Skeleton className="h-full w-full max-w-4xl mx-auto" />
        </div>
      </div>
    );
  }

  return (
    <div className="h-full flex flex-col lg:flex-row">
      <div className="lg:w-80 border-b lg:border-b-0 lg:border-r border-border bg-muted/30">
        <div className="p-6 space-y-6">
          <div>
            <h1 className="text-xl font-semibold flex items-center gap-2" data-testid="text-page-title">
              <FileText className="h-5 w-5 text-primary" />
              Brochure Preview
            </h1>
            <p className="text-sm text-muted-foreground mt-1" data-testid="text-page-description">
              Customize and export your company brochure
            </p>
          </div>

          <Separator />

          <div className="space-y-4">
            <h3 className="text-sm font-medium flex items-center gap-2">
              <Palette className="h-4 w-4" />
              Brand Colors
              {isPending && <Loader2 className="h-3 w-3 animate-spin ml-auto" />}
            </h3>
            {colorInputs.map(({ key, label }) => (
              <div key={key} className="space-y-2">
                <Label htmlFor={key} className="text-sm">
                  {label}
                </Label>
                <div className="flex items-center gap-2">
                  <div
                    className="h-8 w-8 rounded-md border border-border cursor-pointer"
                    style={{ backgroundColor: profile.branding[key] }}
                    onClick={() => document.getElementById(`${key}-picker`)?.click()}
                    data-testid={`color-swatch-${key}`}
                  />
                  <input
                    type="color"
                    id={`${key}-picker`}
                    value={profile.branding[key]}
                    onChange={(e) => handleColorChange(key, e.target.value)}
                    className="sr-only"
                    data-testid={`color-picker-${key}`}
                  />
                  <Input
                    id={key}
                    value={profile.branding[key]}
                    onChange={(e) => handleColorChange(key, e.target.value)}
                    className="flex-1 font-mono text-xs"
                    data-testid={`input-color-${key}`}
                  />
                </div>
              </div>
            ))}
          </div>

          <Separator />

          <div className="space-y-3">
            <h3 className="text-sm font-medium">Actions</h3>
            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={handlePrint}
              data-testid="button-print"
            >
              <Printer className="h-4 w-4" />
              Print Brochure
            </Button>
            <Button
              variant="outline"
              className="w-full gap-2"
              onClick={() => toast({ title: "PDF export coming soon", description: "This feature is in development." })}
              data-testid="button-export-pdf"
            >
              <Download className="h-4 w-4" />
              Export as PDF
            </Button>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-hidden">
        <ScrollArea className="h-full">
          <div className="p-6 lg:p-8">
            <div className="max-w-4xl mx-auto">
              {!hasContent ? (
                <Card className="text-center py-16" data-testid="empty-brochure">
                  <CardContent>
                    <Eye className="h-16 w-16 mx-auto mb-4 text-muted-foreground/50" />
                    <h3 className="text-lg font-medium mb-2">No content to preview</h3>
                    <p className="text-sm text-muted-foreground">
                      Start by adding company information, team members, or projects
                    </p>
                  </CardContent>
                </Card>
              ) : (
                <div
                  className="bg-white dark:bg-white rounded-lg shadow-lg overflow-hidden print:shadow-none"
                  data-testid="brochure-content"
                  style={{
                    "--brochure-primary": profile.branding.primary,
                    "--brochure-secondary": profile.branding.secondary,
                    "--brochure-text": profile.branding.text,
                    "--brochure-bg": profile.branding.background,
                  } as React.CSSProperties}
                >
                  <div
                    className="p-8 text-white"
                    style={{ backgroundColor: profile.branding.primary }}
                  >
                    <div className="max-w-3xl mx-auto">
                      <h1 className="text-4xl font-bold mb-2" data-testid="brochure-company-name">
                        {profile.name || "Company Name"}
                      </h1>
                      {profile.legalName && (
                        <p className="text-lg opacity-90" data-testid="brochure-legal-name">
                          {profile.legalName}
                        </p>
                      )}
                    </div>
                  </div>

                  <div
                    className="p-8"
                    style={{
                      backgroundColor: profile.branding.background,
                      color: profile.branding.text,
                    }}
                  >
                    <div className="max-w-3xl mx-auto space-y-8">
                      {profile.description && (
                        <section data-testid="brochure-section-about">
                          <h2
                            className="text-2xl font-semibold mb-4 flex items-center gap-2"
                            style={{ color: profile.branding.primary }}
                          >
                            <Building2 className="h-6 w-6" />
                            About Us
                          </h2>
                          <p className="text-base leading-relaxed" data-testid="brochure-description">
                            {profile.description}
                          </p>
                        </section>
                      )}

                      {(profile.contactEmail || profile.phone || profile.address) && (
                        <section data-testid="brochure-section-contact">
                          <h2
                            className="text-2xl font-semibold mb-4"
                            style={{ color: profile.branding.primary }}
                          >
                            Contact Information
                          </h2>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {profile.contactEmail && (
                              <div className="flex items-center gap-3" data-testid="brochure-email">
                                <Mail
                                  className="h-5 w-5"
                                  style={{ color: profile.branding.secondary }}
                                />
                                <span>{profile.contactEmail}</span>
                              </div>
                            )}
                            {profile.phone && (
                              <div className="flex items-center gap-3" data-testid="brochure-phone">
                                <Phone
                                  className="h-5 w-5"
                                  style={{ color: profile.branding.secondary }}
                                />
                                <span>{profile.phone}</span>
                              </div>
                            )}
                            {profile.address && (
                              <div className="flex items-center gap-3" data-testid="brochure-address">
                                <MapPin
                                  className="h-5 w-5"
                                  style={{ color: profile.branding.secondary }}
                                />
                                <span>{profile.address}</span>
                              </div>
                            )}
                            {profile.countries && (
                              <div className="flex items-center gap-3" data-testid="brochure-countries">
                                <Globe
                                  className="h-5 w-5"
                                  style={{ color: profile.branding.secondary }}
                                />
                                <span>{profile.countries}</span>
                              </div>
                            )}
                          </div>
                        </section>
                      )}

                      {(profile.mainExpertise.length > 0 || profile.industries.length > 0) && (
                        <section data-testid="brochure-section-expertise">
                          <h2
                            className="text-2xl font-semibold mb-4"
                            style={{ color: profile.branding.primary }}
                          >
                            Expertise & Industries
                          </h2>
                          {profile.mainExpertise.length > 0 && (
                            <div className="mb-4">
                              <h3 className="text-sm font-medium mb-2 uppercase tracking-wide opacity-70">
                                Areas of Expertise
                              </h3>
                              <div className="flex flex-wrap gap-2" data-testid="brochure-expertise-list">
                                {profile.mainExpertise.map((exp) => (
                                  <span
                                    key={exp}
                                    className="px-3 py-1 rounded-full text-sm text-white"
                                    style={{ backgroundColor: profile.branding.secondary }}
                                  >
                                    {exp}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                          {profile.industries.length > 0 && (
                            <div>
                              <h3 className="text-sm font-medium mb-2 uppercase tracking-wide opacity-70">
                                Industries Served
                              </h3>
                              <div className="flex flex-wrap gap-2" data-testid="brochure-industries-list">
                                {profile.industries.map((ind) => (
                                  <span
                                    key={ind}
                                    className="px-3 py-1 rounded-full text-sm border"
                                    style={{ borderColor: profile.branding.secondary }}
                                  >
                                    {ind}
                                  </span>
                                ))}
                              </div>
                            </div>
                          )}
                        </section>
                      )}

                      {profile.services.length > 0 && (
                        <section data-testid="brochure-section-services">
                          <h2
                            className="text-2xl font-semibold mb-4 flex items-center gap-2"
                            style={{ color: profile.branding.primary }}
                          >
                            <Briefcase className="h-6 w-6" />
                            Services & Products
                          </h2>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" data-testid="brochure-services-list">
                            {profile.services.map((service) => (
                              <div
                                key={service.id}
                                className="p-4 rounded-lg border"
                                style={{ borderColor: profile.branding.secondary + "40" }}
                              >
                                <h3 className="font-semibold mb-2">{service.title}</h3>
                                <p className="text-sm opacity-80">{service.description}</p>
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {profile.team.length > 0 && (
                        <section data-testid="brochure-section-team">
                          <h2
                            className="text-2xl font-semibold mb-4 flex items-center gap-2"
                            style={{ color: profile.branding.primary }}
                          >
                            <Users className="h-6 w-6" />
                            Our Team
                          </h2>
                          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4" data-testid="brochure-team-list">
                            {profile.team.map((member) => (
                              <div key={member.id} className="text-center">
                                <div
                                  className="w-20 h-20 mx-auto rounded-full flex items-center justify-center text-white text-xl font-bold mb-3"
                                  style={{ backgroundColor: profile.branding.secondary }}
                                >
                                  {member.name.split(" ").map((n) => n[0]).join("").toUpperCase().slice(0, 2)}
                                </div>
                                <h3 className="font-semibold">{member.name}</h3>
                                <p
                                  className="text-sm"
                                  style={{ color: profile.branding.primary }}
                                >
                                  {member.role}
                                </p>
                              </div>
                            ))}
                          </div>
                        </section>
                      )}

                      {profile.portfolio.length > 0 && (
                        <section data-testid="brochure-section-projects">
                          <h2
                            className="text-2xl font-semibold mb-4 flex items-center gap-2"
                            style={{ color: profile.branding.primary }}
                          >
                            <CheckCircle2 className="h-6 w-6" />
                            Selected Projects
                          </h2>
                          <div className="space-y-4" data-testid="brochure-projects-list">
                            {profile.portfolio.slice(0, 5).map((project) => (
                              <div
                                key={project.id}
                                className="p-4 rounded-lg border"
                                style={{ borderColor: profile.branding.secondary + "40" }}
                              >
                                <div className="flex items-start justify-between gap-4">
                                  <div>
                                    <h3 className="font-semibold">{project.title}</h3>
                                    <p className="text-sm opacity-70">
                                      {project.year} | {project.country}
                                    </p>
                                  </div>
                                  {project.validationStatus === "validated" && (
                                    <CheckCircle2
                                      className="h-5 w-5 text-green-600 shrink-0"
                                    />
                                  )}
                                </div>
                                {project.summary && (
                                  <p className="text-sm mt-2 opacity-80 line-clamp-2">
                                    {project.summary}
                                  </p>
                                )}
                              </div>
                            ))}
                          </div>
                        </section>
                      )}
                    </div>
                  </div>

                  <div
                    className="p-6 text-center text-white text-sm"
                    style={{ backgroundColor: profile.branding.primary }}
                  >
                    <p data-testid="brochure-footer">
                      Generated with ekspert.ai | {new Date().getFullYear()}
                    </p>
                  </div>
                </div>
              )}
            </div>
          </div>
        </ScrollArea>
      </div>
    </div>
  );
}
