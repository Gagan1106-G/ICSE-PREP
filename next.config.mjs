/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true
  },
  experimental: {
    serverComponentsExternalPackages: ["sharp", "@napi-rs/canvas", "pdfjs-dist"]
  }
};

export default nextConfig;
