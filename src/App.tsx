import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "./lib/queryClient";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { lazy, Suspense } from "react";
import { FavoritesProvider } from "./contexts/FavoritesContext";
import { AuthProvider } from "./contexts/AuthContext";
import { RequireOnboarding } from "./components/auth/RequireOnboarding";
import { SwipeBackGesture } from "./components/navigation/SwipeBackGesture";
import { AppSplash } from "./components/splash/AppSplash";
import { PushRegistration } from "./components/permissions/PushRegistration";
import { OfflineOverlay } from "./components/errors/OfflineOverlay";

const Index = lazy(() => import("./pages/Index"));
const NotFound = lazy(() => import("./pages/NotFound"));
const FriendProfilePage = lazy(() => import("./pages/FriendProfilePage"));
const FollowListPage = lazy(() => import("./pages/FollowListPage"));
const CreatorItinerariesPage = lazy(() => import("./pages/CreatorItinerariesPage"));
const VisitedPlacesPage = lazy(() => import("./pages/VisitedPlacesPage"));
const AuthPage = lazy(() => import("./pages/AuthPage"));
const OnboardingPage = lazy(() => import("./pages/OnboardingPage"));
const TmpCreatorDonePreview = lazy(() => import("./pages/TmpCreatorDonePreview")); // TMP-PREVIEW
const InvitePage = lazy(() => import("./pages/InvitePage"));
const ReferralRedirectPage = lazy(() => import("./pages/ReferralRedirectPage"));
const SharedItineraryPage =lazy(() => import("./pages/SharedItineraryPage"));
const ResetPasswordPage = lazy(() => import("./pages/ResetPasswordPage"));

import { Loader2 } from "lucide-react";

const RouteFallback = () => (
  <div className="flex h-[100dvh] w-full items-center justify-center bg-background">
    <Loader2 className="w-8 h-8 animate-spin text-muted-foreground opacity-50" />
  </div>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
        <FavoritesProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <AppSplash />
            <BrowserRouter>
              <SwipeBackGesture />
              <PushRegistration />
              <OfflineOverlay />
                <Suspense fallback={<RouteFallback />}>
                  <Routes>
                    <Route path="/login" element={<AuthPage />} />
                    <Route path="/reset-password" element={<ResetPasswordPage />} />
                    <Route path="/auth" element={<Navigate to="/login" replace />} />
                    <Route path="/onboarding" element={<OnboardingPage />} />
                    <Route path="/tmp-creator-done" element={<TmpCreatorDonePreview />} /> {/* TMP-PREVIEW */}
                    <Route path="/convite/:token" element={<InvitePage />} />
                    <Route path="/i/:code" element={<ReferralRedirectPage />} />
                    <Route path="/erro" element={<NotFound />} />
                    <Route path="/" element={<Navigate to="/home" replace />} />
                    <Route path="/home" element={<RequireOnboarding><Index /></RequireOnboarding>} />
                    <Route path="/profile" element={<RequireOnboarding><FriendProfilePage /></RequireOnboarding>} />
                    <Route path="/u/:username" element={<RequireOnboarding><FriendProfilePage /></RequireOnboarding>} />
                    <Route path="/u/:username/seguidores" element={<RequireOnboarding><FollowListPage initialTab="followers" /></RequireOnboarding>} />
                    <Route path="/u/:username/seguindo" element={<RequireOnboarding><FollowListPage initialTab="following" /></RequireOnboarding>} />
                    <Route path="/u/:username/roteiros" element={<RequireOnboarding><CreatorItinerariesPage /></RequireOnboarding>} />
                    <Route path="/u/:username/lugares" element={<RequireOnboarding><VisitedPlacesPage /></RequireOnboarding>} />
                    <Route path="/me/lugares" element={<RequireOnboarding><VisitedPlacesPage /></RequireOnboarding>} />
                    <Route path="/me/roteiros" element={<RequireOnboarding><CreatorItinerariesPage /></RequireOnboarding>} />
                    <Route path="/me/seguidores" element={<RequireOnboarding><FollowListPage initialTab="followers" /></RequireOnboarding>} />
                    <Route path="/me/seguindo" element={<RequireOnboarding><FollowListPage initialTab="following" /></RequireOnboarding>} />
                    <Route path="/r/:datasetId" element={<RequireOnboarding><SharedItineraryPage /></RequireOnboarding>} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
            </BrowserRouter>
          </TooltipProvider>
        </FavoritesProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
