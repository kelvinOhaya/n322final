export type ClubImageSource = number | { uri: string };

export type ClubAnnouncement = {
  id: string;
  text: string;
  timestamp: string;
};

export type ClubMemberRole = "organizer" | "officer" | "member";
export type ClubMembershipStatus = "active" | "pending" | "left";

export type ClubMemberRecord = {
  membershipId: string;
  clubId: string;
  userId: string;
  displayName: string;
  bio?: string;
  avatar: ClubImageSource | null;
  role: ClubMemberRole;
  status: ClubMembershipStatus;
};

export type Club = {
  id: string;
  name: string;
  membersList: ClubMemberRecord[];
  category: string;
  image: ClubImageSource | null;
  banner: ClubImageSource | null;
  location: string;
  description: string;
  isOrganizer: boolean;
  isJoined: boolean;
  announcements?: ClubAnnouncement[];
};

export function getClubMembers(club: Club): ClubMemberRecord[] {
  return (club.membersList ?? []).filter((member) => member.status === "active");
}

export function getClubMemberCount(club: Club): number {
  return getClubMembers(club).length;
}
