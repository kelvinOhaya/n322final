import type { ClubImageSource } from "@/data/clubs";

export type CampusEvent = {
  id: string;
  title: string;
  category: string;
  hostClub: string;
  hostClubId: string;
  dateLabel: string;
  timeLabel: string;
  location: string;
  address: string;
  description: string;
  capacity: number | null;
  spotsRemaining: number | null;
  admission: string;
  attendanceAccess: "public" | "approval";
  coverImage: ClubImageSource | null;
  startsAt: string;
};

