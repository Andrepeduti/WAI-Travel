import type { ComponentType, SVGProps } from 'react';
import { Facebook, Instagram, Twitter, Youtube } from 'lucide-react';

type IconProps = { size?: number; className?: string };

const TikTok = ({ size = 20, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" className={className} aria-hidden>
    <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z" />
  </svg>
);

const Reddit = ({ size = 20, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <ellipse cx="12" cy="14.5" rx="7.5" ry="5" />
    <circle cx="19.5" cy="11" r="1.6" />
    <circle cx="4.5" cy="11" r="1.6" />
    <circle cx="17.5" cy="3.5" r="1.4" />
    <path d="M12 9.5 13.2 3l4.3.5" />
    <circle cx="9.2" cy="13.8" r=".9" fill="currentColor" stroke="none" />
    <circle cx="14.8" cy="13.8" r=".9" fill="currentColor" stroke="none" />
    <path d="M9.6 16.6c1.5 1 3.3 1 4.8 0" />
  </svg>
);

const Snapchat = ({ size = 20, className }: IconProps) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
    <path d="M12 3c-3 0-4.6 2.2-4.6 5v2.2c-.8.3-1.7.4-2.4.6.1.8 1.4 1.2 2.4 1.4-.4 1.4-1.5 2.4-2.9 3 .3.7 1.8.8 2.9 1 .3.5.4 1.3.8 1.5.9.2 1.8-.5 3.3-.5s2.4.7 3.3.5c.4-.2.5-1 .8-1.5 1.1-.2 2.6-.3 2.9-1-1.4-.6-2.5-1.6-2.9-3 1-.2 2.3-.6 2.4-1.4-.7-.2-1.6-.3-2.4-.6V8c0-2.8-1.6-5-4.6-5Z" />
  </svg>
);

export interface SocialNetwork {
  id: string;
  label: string;
  Icon: ComponentType<IconProps & SVGProps<SVGSVGElement>>;
}

export const SOCIAL_NETWORKS: SocialNetwork[] = [
  { id: 'instagram', label: 'Instagram', Icon: ({ size = 20, className }) => <Instagram size={size} className={className} /> },
  { id: 'tiktok', label: 'TikTok', Icon: TikTok },
  { id: 'youtube', label: 'YouTube', Icon: ({ size = 20, className }) => <Youtube size={size} className={className} /> },
  { id: 'twitter', label: 'X (Twitter)', Icon: ({ size = 20, className }) => <Twitter size={size} className={className} /> },
  { id: 'facebook', label: 'Facebook', Icon: ({ size = 20, className }) => <Facebook size={size} className={className} /> },
  { id: 'reddit', label: 'Reddit', Icon: Reddit },
  { id: 'snapchat', label: 'Snapchat', Icon: Snapchat },
];
