declare global {
  namespace Express {
    interface Request {
      user?: {
        id: string;
        code: string;
        name: string;
        email: string;
        role: string;
        ranking: number;
      };
    }
  }
}

export {};
