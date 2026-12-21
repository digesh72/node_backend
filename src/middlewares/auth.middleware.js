import { User } from "../models/user.models.js";
import { ProjectMember } from "../models/projectmembers.models.js";
import { asyncHandler } from "../utils/async-handler.js";
import { ApiError } from "../utils/api-error.js";
import jwt from "jsonwebtoken";

export const verifyJWT = asyncHandler(async (req, res, next) => {
  //this will try to get accessToken from cookies or req.header
  const token =
    req.cookies?.accessToken ||
    req.header("Authorization")?.replace("Bearer ", "");

  if (!token) {
    throw new ApiError(401, "Unauthorized request");
  }

  try {
    //this will verify token get from the cookies or req.header
    const decodedToken = jwt.verify(token, process.env.ACCESS_TOKEN_SECRET);

    //throw req.body or req.header we get information like id,username,email base on req we are find the user is present in our database or not
    const jwtCheckingUser = await User.findById(decodedToken._id).select(
      "-password -refreshToken -emailVerificationToken -emailVerificationExpiry",
    );

    if (!jwtCheckingUser) {
      throw new ApiError(401, "Invalid access token");
    }

    //in req we are filling additional property as user by whatever find by our database query.
    req.user = jwtCheckingUser;

    next();
  } catch (error) {
    throw new ApiError(401, "Invalid access token");
  }
});

export const validateProjectPermission = (roles = []) => {
  asyncHandler(async (req, res, next) => {
    const { projectId } = req.params;

    if (!projectId) {
      throw new ApiError(400, "project id is missing");
    }

    const project = await ProjectMember.findOne({
      project: new mongoose.Types.ObjectId(projectId),
      user: new mongoose.Types.ObjectId(req.user._id),
    });

    if (!project) {
      throw new ApiError(400, "project not found");
    }

    const givenRole = project?.role;

    req.user.role = givenRole;

    if (!roles.includes(givenRole)) {
      throw new ApiError(
        403,
        "You do not have permission to perform this actions",
      );
    }

    next();
  });
};
