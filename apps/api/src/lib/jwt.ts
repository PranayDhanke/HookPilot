import jwt, { type JwtPayload } from "jsonwebtoken";
import { config } from "../config/config";

//prefetch the jwt secret
const jwt_secret = config.JWT_SECRET;

//interface for the token payload
export interface TokenPayload extends JwtPayload {
  sub: string;
}

//to verify the jwt token
export const verifyJWT = (token: string): TokenPayload => {
  return jwt.verify(token, jwt_secret, {
    algorithms: ["HS256"],
  }) as TokenPayload;
};

//to sign the jwt token
export const signJWT = (userId: string): string => {
  return jwt.sign({ sub: userId }, jwt_secret, {
    algorithm: "HS256",
    expiresIn: "15m",
  });
};
