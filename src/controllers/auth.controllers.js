import { User } from "../models/user.models.js";
import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
import { emailVerificationMailgenContent, sendEmail } from "../utils/mail.js";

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

    //this will save only refresh token inside the database and it does not check for validate because of validatebeforeSave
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

export { registerUser };
