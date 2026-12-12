import "@/App.css";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { Toaster } from "sonner";
import { JourneyProvider } from "@/context/JourneyContext";
import { I18nProvider } from "@/i18n/I18nContext";
import AppShell from "@/components/AppShell";
import Home from "@/pages/Home";
import Timeline from "@/pages/Timeline";
import MapPage from "@/pages/MapPage";
import Summary from "@/pages/Summary";

function App() {
  return (
    <I18nProvider>
    <JourneyProvider>
      <BrowserRouter basename={process.env.PUBLIC_URL || undefined}>
        <AppShell>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/add" element={<Home />} />
            <Route path="/photos" element={<Timeline />} />
            <Route path="/timeline" element={<Timeline />} />
            <Route path="/map" element={<MapPage />} />
            <Route path="/summary" element={<Summary />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </AppShell>
        <Toaster
          position="bottom-right"
          richColors
          theme="light"
          toastOptions={{
            style: {
              fontFamily: "DM Sans, sans-serif",
              borderRadius: "1rem",
            },
          }}
        />
      </BrowserRouter>
    </JourneyProvider>
    </I18nProvider>
  );
}

export default App;
