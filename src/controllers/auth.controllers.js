import { User } from "../models/user.models.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import {
  emailVerificationMailgenContent,
  forgotPasswordMailgenContent,
  sendEmail,
} from "../utils/mail.js";
import crypto from "node:crypto";
import jwt from "jsonwebtoken";

const generateAccessAndRefreshTokens = async (userId) => {
  try {
    //find the user
    const userAtRt = await User.findById(userId);

    //access token create
    const accessToken = userAtRt.generateAccessToken();

    //refresh token create
    const refreshToken = userAtRt.generateRefreshToken();

    //it just populate the field inside database
    userAtRt.refreshToken = refreshToken;

    //this will save only refresh token inside the database and it does not check for validate because of validate before Save
    await userAtRt.save({ validateBeforeSave: false });

    return { accessToken, refreshToken };
  } catch (error) {
    throw new ApiError(
      500,
      "Something went wrong while generating access token ",
    );
  }
};

const registerUser = asyncHandler(async (req, res) => {
  //we are taking data from the frontend using body
  const { email, username, password, role } = req.body;

  //it checks either username or email present inside the database
  const existedUser = await User.findOne({
    $or: [{ username }, { email }],
  });

  if (existedUser) {
    throw new ApiError(409, "User with email or username already exists", []);
  }

  //all the information is right then it will save new user inside the database
  const newUser = await User.create({
    email,
    password,
    username,
    isEmailVerified: false,
  });

  //generate the email verification token and tokenExpiry
  const { unHashedToken, hashedToken, tokenExpiry } =
    newUser.generateTemporaryToken();

  newUser.emailVerificationToken = hashedToken;

  newUser.emailVerificationExpiry = tokenExpiry;

  await newUser.save({ validateBeforeSave: false });

  await sendEmail({
    email: newUser?.email,
    //this are date are goes inside options in mail.js file
    subject: "Please verify your email",
    mailgenContent: emailVerificationMailgenContent(
      newUser.username,
      //this how we create the dynamic link for sending email verification token
      `${req.protocol}://${req.get("host")}/api/v1/users/verify-email/${unHashedToken}`,
    ),
  });

  //this send request to the server to check all we have the data or not so we can show to user is he/she registered or not
  const createdUser = await User.findById(newUser._id).select(
    "-password -refreshToken -emailVerificationToken -emailVerificationExpiry",
  );

  if (!createdUser) {
    throw new ApiError(500, "Something went wrong while registering a user");
  }

  return res
    .status(201)
    .json(
      new ApiResponse(
        201,
        { user: createdUser },
        "User registered successfully and verification email has been sent or your email.",
      ),
    );
});

const login = asyncHandler(async (req, res) => {
  const { email, password, username } = req.body;
  //if you want username and email as login field
  // if (!username || !email) {
  if (!email) {
    throw new ApiError(400, "Username or email is required.");
  }

  const findUser = await User.findOne({ email });

  if (!findUser) {
    throw new ApiError(400, "User does not exists");
  }

  //check the password is correct or not
  const isPasswordValid = await findUser.isPasswordCorrect(password);

  if (!isPasswordValid) {
    throw new ApiError(400, "Invalid credentials");
  }

  const { accessToken, refreshToken } = await generateAccessAndRefreshTokens(
    findUser._id,
  );

  const loggedInUser = await User.findById(findUser._id).select(
    "-password -refreshToken -emailVerificationToken -emailVerificationExpiry",
  );

  //setting up the cookies
  const options = {
    //only secure cookies goes here
    //only browser can manipulate the cookies
    httpOnly: true,
    secure: true,
  };

  return res
    .status(200)
    .cookie("accessToken", accessToken, options)
    .cookie("refreshToken", refreshToken, options)
    .json(
      new ApiResponse(
        200,
        {
          user: loggedInUser,
          accessToken,
          refreshToken,
        },
        "User logged in successfully",
      ),
    );
});

const logoutUser = asyncHandler(async (req, res) => {
  await User.findByIdAndUpdate(
    req.user._id,
    {
      $set: {
        refreshToken: "",
      },
    },
    {
      returnDocument: "after",
    },
  );

  const options = {
    httpOnly: true,
    secure: true,
  };

  return res
    .status(200)
    .clearCookie("accessToken", options)
    .clearCookie("refreshToken", options)
    .json(new ApiResponse(200, {}, "User logged out."));
});

const getCurrentUser = asyncHandler(async (req, res) => {
  return res
    .status(200)
    .json(new ApiResponse(200, req.user, "Current user fetched successfully."));
});

const verifyEmail = asyncHandler(async (req, res) => {
  //we taking data from req.params because during register the user we are sending email verification link so throw that link we are accessing the data
  const { verificationToken } = req.params;

  if (!verificationToken) {
    throw new ApiError(400, "Email verification token is missing");
  }

  //we are encrypt the data again
  let hashedToken = crypto
    .createHash("sha256")
    .update(verificationToken)
    .digest("hex");

  //we are find the user based on emailVerificationToken and emailVerificationExpiry
  const emailVerificationUser = await User.findOne({
    emailVerificationToken: hashedToken,
    emailVerificationExpiry: { $gt: Date.now() },
  });

  if (!emailVerificationUser) {
    throw new ApiError(400, "Token is invalid or expired");
  }

  //after find the user we are clearing saved data from emailVerificationToken
  emailVerificationUser.emailVerificationToken = undefined;

  //after find the user we are clearing saved data from emailVerificationExpiry
  emailVerificationUser.emailVerificationExpiry = undefined;

  //we set false to true for the  isEmailVerified inside emailVerificationUser
  emailVerificationUser.isEmailVerified = true;

  //saving the data inside the database
  await emailVerificationUser.save({ validateBeforeSave: false });

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        isEmailVerified: true,
      },
      "Email is verified",
    ),
  );
});

const resendEmailVerification = asyncHandler(async (req, res) => {
  //this data comes from verifyJWT (authentication middleware)
  const findLoggedInUser = await User.findById(req.user?._id);

  if (!findLoggedInUser) {
    throw new ApiError(404, "User does not exist");
  }

  if (findLoggedInUser.isEmailVerified) {
    throw new ApiError(404, "Email is already verified");
  }

  const { unHashedToken, hashedToken, tokenExpiry } =
    findLoggedInUser.generateTemporaryToken();

  findLoggedInUser.emailVerificationToken = hashedToken;

  findLoggedInUser.emailVerificationExpiry = tokenExpiry;

  await findLoggedInUser.save({ validateBeforeSave: false });

  await sendEmail({
    email: findLoggedInUser?.email,
    //this are date are goes inside options in mail.js file
    subject: "Please verify your email",
    mailgenContent: emailVerificationMailgenContent(
      findLoggedInUser.username,
      //this how we create the dynamic link for sending email verification token
      `${req.protocol}://${req.get("host")}/api/v1/users/verify-email/${unHashedToken}`,
    ),
  });

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Mail has been send to your email ID"));
});

const refreshAccessToken = asyncHandler(async (req, res) => {
  //we are getting refreshToken from cookies from verifyJWT or req.body.refreshToken from login method
  const incomingRefreshToken =
    req.cookies.refreshToken || req.body.refreshToken;

  if (!incomingRefreshToken) {
    throw new ApiError(401, "Unauthorized access");
  }

  try {
    //matching the refresh token from cookies or req.body with env token
    const decodedToken = jwt.verify(
      incomingRefreshToken,
      process.env.REFRESH_TOKEN_SECRET,
    );

    //find  the user based on matched token
    const refreshTokenUser = await User.findById(decodedToken?._id);

    if (!refreshTokenUser) {
      throw new ApiError(401, "Invalid refresh token");
    }

    if (incomingRefreshToken !== refreshTokenUser?.refreshToken) {
      throw new ApiError(401, "Refresh token in expired");
    }

    const options = {
      httpOnly: true,
      secure: true,
    };
    //if refresh token is expired then create new access token and refresh token
    const { accessToken, refreshToken: newRefreshToken } =
      await generateAccessAndRefreshTokens(refreshTokenUser._id);

    //saving refresh token inside refreshTokenUser variable
    refreshTokenUser.refreshToken = newRefreshToken;

    //saving inside database
    await refreshTokenUser.save();

    return res
      .status(200)
      .cookie("accessToken", accessToken, options)
      .cookie("refreshToken", newRefreshToken, options)
      .json(
        new ApiResponse(
          200,
          { accessToken, refreshToken: newRefreshToken },
          "Access & Refresh Tokens",
        ),
      );
  } catch (error) {
    throw new ApiError(401, "Invalid refresh token");
  }
});

const forgotPasswordRequest = asyncHandler(async (req, res) => {
  //taking data from request body
  const { email } = req.body;

  //find the user
  const forgotUser = await User.findOne({ email });

  if (!forgotUser) {
    throw new ApiError(404, "User does not exists", []);
  }
  //create the tokens and expiry
  const { unHashedToken, hashedToken, tokenExpiry } =
    forgotUser.generateTemporaryToken();
  //from user model
  forgotUser.forgotPasswordToken = hashedToken;
  //from user model
  forgotUser.forgotPasswordExpiry = tokenExpiry;
  //save the tokens and expiry
  await forgotUser.save({ validateBeforeSave: false });

  await sendEmail({
    email: forgotUser?.email,
    //this are date are goes inside options in mail.js file
    subject: "Password rest request",
    mailgenContent: forgotPasswordMailgenContent(
      forgotUser.username,
      //this how we create the dynamic link for sending email verification token
      `${process.env.FORGOT_PASSWORD_REDIRECT_URL}/${unHashedToken}`,
    ),
  });

  return res
    .status(200)
    .json(
      new ApiResponse(
        200,
        {},
        "Password reset mail has been send on your mail id",
      ),
    );
});

const resetForgotPassword = asyncHandler(async (req, res) => {
  //user is not logged in and want to change the password

  //this data comes from user
  const { resetToken } = req.params;

  //this data enter by the user
  const { newPassword } = req.body;
  //create hashed token
  let hashedToken = crypto
    .createHash("sha256")
    .update(resetToken)
    .digest("hex");

  //find the user based on hashed Token
  const resetPasswordUser = await User.findOne({
    forgotPasswordToken: hashedToken,
    forgotPasswordExpiry: { $gt: Date.now() },
  });

  if (!resetPasswordUser) {
    throw new ApiError(489, "Token is invalid or expired");
  }
  //removed old data
  resetPasswordUser.forgotPasswordExpiry = undefined;
  // removed old data
  resetPasswordUser.forgotPasswordToken = undefined;

  //set new password in the variable
  resetPasswordUser.password = newPassword;

  //save the data inside the database which is store inside the resetPasswordUser variable
  await resetPasswordUser.save({ validateBeforeSave: false });

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password rest successfully"));
});

const changedCurrentPassword = asyncHandler(async (req, res) => {
  //here user is logged in and want to changed password

  //this data comes from user entered from frontend
  const { oldPassword, newPassword } = req.body;

  //this req.user?._id comes from the auth.middleware.js
  const changedPassUser = await User.findById(req.user?._id);

  if (!changedPassUser) {
    throw new ApiError(404, "User is not registered");
  }

  //inside the user.model.js we already written password comparison method isPasswordCorrect
  const isPasswordValid = await changedPassUser.isPasswordCorrect(oldPassword);

  if (!isPasswordValid) {
    throw new ApiError(400, "Invalid old Password");
  }

  changedPassUser.password = newPassword;
  await changedPassUser.save({ validateBeforeSave: false });

  return res
    .status(200)
    .json(new ApiResponse(200, {}, "Password changed successfully"));
});

export {
  registerUser,
  login,
  logoutUser,
  getCurrentUser,
  verifyEmail,
  resendEmailVerification,
  refreshAccessToken,
  forgotPasswordRequest,
  resetForgotPassword,
  changedCurrentPassword,
};
