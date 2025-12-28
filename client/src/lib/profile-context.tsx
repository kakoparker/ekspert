import { createContext, useContext, type ReactNode } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { type CompanyProfile, INITIAL_PROFILE } from "@shared/schema";
import { apiRequest } from "@/lib/queryClient";

interface ProfileContextType {
  profile: CompanyProfile;
  isLoading: boolean;
  error: Error | null;
  updateProfile: (updates: Partial<CompanyProfile>) => void;
  isPending: boolean;
}

const ProfileContext = createContext<ProfileContextType | undefined>(undefined);

export function ProfileProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();

  const { data: profile, isLoading, error } = useQuery<CompanyProfile>({
    queryKey: ["/api/profile"],
    staleTime: 1000 * 60 * 5,
  });

  const updateMutation = useMutation({
    mutationFn: async (updates: Partial<CompanyProfile>) => {
      const response = await apiRequest("PATCH", "/api/profile", updates);
      return response.json();
    },
    onSuccess: (updatedProfile) => {
      queryClient.setQueryData(["/api/profile"], updatedProfile);
    },
    onMutate: async (updates) => {
      await queryClient.cancelQueries({ queryKey: ["/api/profile"] });
      const previousProfile = queryClient.getQueryData<CompanyProfile>(["/api/profile"]);
      if (previousProfile) {
        queryClient.setQueryData(["/api/profile"], {
          ...previousProfile,
          ...updates,
          lastUpdated: Date.now(),
        });
      }
      return { previousProfile };
    },
    onError: (_err, _updates, context) => {
      if (context?.previousProfile) {
        queryClient.setQueryData(["/api/profile"], context.previousProfile);
      }
    },
  });

  const updateProfile = (updates: Partial<CompanyProfile>) => {
    updateMutation.mutate(updates);
  };

  return (
    <ProfileContext.Provider
      value={{
        profile: profile || INITIAL_PROFILE,
        isLoading,
        error: error as Error | null,
        updateProfile,
        isPending: updateMutation.isPending,
      }}
    >
      {children}
    </ProfileContext.Provider>
  );
}

export function useProfile() {
  const context = useContext(ProfileContext);
  if (context === undefined) {
    throw new Error("useProfile must be used within a ProfileProvider");
  }
  return context;
}
