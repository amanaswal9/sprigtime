import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  // Android package name. Pick the final one before the first install you keep:
  // changing it later makes Android treat the app as a different app (data does not carry over).
  appId: "com.personal.sprigtime",
  appName: "Sprigtime",
  webDir: "dist",
  plugins: {
    SystemBars: {
      // Capacitor 8 draws edge to edge and injects --safe-area-inset-* CSS variables
      // (correct even on older Android WebViews where env() reports 0). See styles/index.css.
      insetsHandling: "css",
      initialViewportFitValueHint: "cover",
    },
    LocalNotifications: {
      smallIcon: "ic_stat_sprigtime", // android/app/src/main/res/drawable/ic_stat_sprigtime.xml
      iconColor: "#D9452E",
    },
  },
};

export default config;
