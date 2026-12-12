"use client";

import React from "react";
import { ITEMS } from "@/shared/items";

export function ItemSprite({ itemId, size = 30 }: { itemId: string; size?: number }) {
  const def = ITEMS[itemId];
  const primary = def?.color || "#d4c39d";
  const accent = def?.accentColor || "#7d6a49";
  const icon = def?.icon || "scroll";

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className="drop-shadow-[0_1.5px_1px_rgba(0,0,0,0.85)]"
    >
      {icon === "coins" && (
        <>
          <ellipse cx="13" cy="21" rx="7" ry="4" fill={accent} stroke="#1a120b" strokeWidth="1.5" />
          <ellipse cx="13" cy="18" rx="7" ry="4" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
          <ellipse cx="19" cy="14" rx="7" ry="4" fill={accent} stroke="#1a120b" strokeWidth="1.5" />
          <ellipse cx="19" cy="11" rx="7" ry="4" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
        </>
      )}
      {icon === "spade" && (
        <>
          <path d="M23 5L11 17" stroke={accent} strokeWidth="3" strokeLinecap="round" />
          <path d="M21 4L27 10" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M13 15L6 20L12 26L17 19Z" fill={primary} stroke="#1a120b" strokeWidth="1.6" />
        </>
      )}
      {icon === "axe" && (
        <>
          <path d="M9 26L23 8" stroke={accent} strokeWidth="3.2" strokeLinecap="round" />
          <path d="M17 7C21 5 26 7 27 13C23 15 19 14 16 11Z" fill={primary} stroke="#1a120b" strokeWidth="1.6" />
        </>
      )}
      {icon === "sling" && (
        <>
          <path d="M8 24C7 14 14 7 24 8" stroke={primary} strokeWidth="2.6" strokeLinecap="round" />
          <path d="M10 25C18 24 24 18 24 9" stroke={accent} strokeWidth="2" strokeDasharray="3 2" />
          <ellipse cx="11" cy="22" rx="4.5" ry="3" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
          <circle cx="11" cy="22" r="1.8" fill="#aeb6bd" />
        </>
      )}
      {icon === "dagger" && (
        <>
          <path d="M25 6L12 19L10 22L13 20L26 7Z" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
          <path d="M10 16L16 22" stroke={accent} strokeWidth="2.5" strokeLinecap="round" />
          <path d="M11 21L7 25" stroke={accent} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
      {icon === "shield" && (
        <>
          <path d="M16 4L26 8V16C26 22 21 26 16 28C11 26 6 22 6 16V8L16 4Z" fill={primary} stroke="#1a120b" strokeWidth="1.6" />
          <circle cx="16" cy="15" r="4" fill={accent} stroke="#1a120b" strokeWidth="1.2" />
        </>
      )}
      {icon === "armor" && (
        <>
          <path d="M10 6L16 9L22 6L27 11L24 16L22 14V26H10V14L8 16L5 11L10 6Z" fill={primary} stroke="#1a120b" strokeWidth="1.6" />
          <rect x="10" y="18" width="12" height="3" fill={accent} />
        </>
      )}
      {icon === "crown" && (
        <path d="M5 22L7 10L12 15L16 7L20 15L25 10L27 22H5Z" fill={primary} stroke="#1a120b" strokeWidth="1.6" />
      )}
      {icon === "logs" && (
        <>
          <rect x="5" y="15" width="20" height="8" rx="3" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
          <rect x="8" y="9" width="19" height="7" rx="3" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
          <circle cx="24" cy="19" r="3" fill={accent} stroke="#1a120b" strokeWidth="1.2" />
        </>
      )}
      {icon === "ore" && (
        <>
          <polygon points="7,23 5,14 13,7 24,9 27,19 20,25" fill="#6b665f" stroke="#1a120b" strokeWidth="1.6" />
          <polygon points="12,12 16,10 18,15 13,16" fill={primary} />
          <polygon points="19,17 23,15 24,20 19,21" fill={accent} />
          <polygon points="9,18 13,17 14,22 9,22" fill={primary} />
        </>
      )}
      {icon === "bar" && (
        <>
          <polygon points="5,20 11,11 27,11 21,20" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
          <polygon points="5,20 21,20 21,24 5,24" fill={accent} stroke="#1a120b" strokeWidth="1.5" />
          <polygon points="21,20 27,11 27,15 21,24" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
        </>
      )}
      {icon === "lamp" && (
        <>
          <path d="M16 25V9M10 14C10 18 22 18 22 14M11 25H21" stroke={primary} strokeWidth="2.6" strokeLinecap="round" />
          <circle cx="16" cy="7" r="2.2" fill={accent} />
          <circle cx="10" cy="11" r="2" fill={accent} />
          <circle cx="22" cy="11" r="2" fill={accent} />
        </>
      )}
      {icon === "fish" && (
        <>
          <path d="M6 16C10 10 19 9 24 16C19 23 10 22 6 16Z" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
          <polygon points="23,16 29,11 28,21" fill={accent} stroke="#1a120b" strokeWidth="1.4" />
          <circle cx="11" cy="15" r="1.4" fill="#1a120b" />
        </>
      )}
      {icon === "herb" && (
        <>
          <path d="M16 26C16 18 16 12 16 7" stroke={accent} strokeWidth="2.2" />
          <ellipse cx="11" cy="17" rx="5" ry="3" transform="rotate(-25 11 17)" fill={primary} stroke="#1a120b" strokeWidth="1.3" />
          <ellipse cx="21" cy="15" rx="5" ry="3" transform="rotate(25 21 15)" fill={primary} stroke="#1a120b" strokeWidth="1.3" />
          <ellipse cx="16" cy="10" rx="4" ry="3" fill={primary} stroke="#1a120b" strokeWidth="1.3" />
        </>
      )}
      {icon === "stew" && (
        <>
          <path d="M6 15H26C26 22 22 26 16 26C10 26 6 22 6 15Z" fill="#593f2b" stroke="#1a120b" strokeWidth="1.6" />
          <ellipse cx="16" cy="15" rx="10" ry="3.5" fill={primary} stroke="#1a120b" strokeWidth="1.4" />
          <path d="M12 9C12 7 14 7 14 5M18 9C18 7 20 7 20 5" stroke={accent} strokeWidth="1.8" strokeLinecap="round" />
        </>
      )}
      {icon === "manna" && (
        <>
          <circle cx="16" cy="16" r="10" fill={primary} stroke="#1a120b" strokeWidth="1.6" />
          <circle cx="16" cy="16" r="6" fill={accent} opacity="0.55" />
          <circle cx="13" cy="14" r="1.2" fill="#9c7a38" />
          <circle cx="19" cy="15" r="1.2" fill="#9c7a38" />
          <circle cx="16" cy="19" r="1.2" fill="#9c7a38" />
        </>
      )}
      {icon === "stone" && (
        <>
          <ellipse cx="13" cy="19" rx="6" ry="4.5" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
          <ellipse cx="20" cy="15" rx="5.5" ry="4" fill={accent} stroke="#1a120b" strokeWidth="1.5" />
        </>
      )}
      {icon === "hide" && (
        <path d="M8 7L16 10L24 7L26 15L23 25L16 22L9 25L6 15Z" fill={primary} stroke="#1a120b" strokeWidth="1.6" />
      )}
      {icon === "scroll" && (
        <>
          <rect x="8" y="6" width="16" height="20" rx="2" fill={primary} stroke="#1a120b" strokeWidth="1.5" />
          <rect x="6" y="5" width="20" height="4" rx="2" fill={accent} stroke="#1a120b" strokeWidth="1.4" />
          <rect x="6" y="23" width="20" height="4" rx="2" fill={accent} stroke="#1a120b" strokeWidth="1.4" />
          <path d="M11 13H21M11 17H19" stroke="#594529" strokeWidth="1.6" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
}
