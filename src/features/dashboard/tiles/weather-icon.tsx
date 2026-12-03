import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Moon, Snowflake, Sun } from "lucide-react";
import type { WeatherIcon as WeatherIconKey } from "@/lib/weather/codes";

export function WeatherIcon({ icon, isDay = true, className }: { icon: WeatherIconKey; isDay?: boolean; className?: string }) {
  const props = { className, "aria-hidden": true } as const;
  switch (icon) {
    case "sun":
      return isDay ? <Sun {...props} /> : <Moon {...props} />;
    case "partly":
      return <CloudSun {...props} />;
    case "cloud":
      return <Cloud {...props} />;
    case "fog":
      return <CloudFog {...props} />;
    case "drizzle":
      return <CloudDrizzle {...props} />;
    case "rain":
      return <CloudRain {...props} />;
    case "snow":
      return <Snowflake {...props} />;
    case "storm":
      return <CloudLightning {...props} />;
  }
}
