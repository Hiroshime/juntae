export type SecretSantaStatus = "OPEN" | "READY" | "DRAWN";

export type SecretSantaPerson = { id: string; name: string };
export type SecretSantaPair = { giver: SecretSantaPerson; recipient: SecretSantaPerson };
export type SecretSantaSummary = {
  id: string;
  title: string;
  description: string | null;
  registrationClosesAt: string;
  timezone: string;
  status: SecretSantaStatus;
  drawnAt: string | null;
  createdAt: string;
  createdByName: string;
  participantCount: number;
  participating: boolean;
  canManage: boolean;
  canDraw: boolean;
  canReveal: boolean;
  serverNow: string;
};
export type SecretSantaDetail = SecretSantaSummary & {
  participants: SecretSantaPerson[];
  myRecipient: SecretSantaPerson | null;
};
