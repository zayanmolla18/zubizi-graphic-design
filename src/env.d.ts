declare namespace App {
  interface Locals {
    user: {
      id: string;
      name: string;
      email: string;
      expiresAt: number;
      sessionId: string;
    } | null;
  }
}
