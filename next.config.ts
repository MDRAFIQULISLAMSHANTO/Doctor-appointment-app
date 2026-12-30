import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The old booking page is gone; links already shared that name a doctor
  // still reach that doctor's booking page.
  async redirects() {
    return [
      {
        source: "/appointment",
        has: [{ type: "query", key: "doctor", value: "(?<doctor>[a-z0-9-]+)" }],
        destination: "/:doctor/book",
        permanent: false,
      },
    ];
  },
};

export default nextConfig;
