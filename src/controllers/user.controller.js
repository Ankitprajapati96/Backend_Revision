import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import {User} from '../models/user.model.js'
import {uploadOnCloudinary} from '../utils/cloudinary.js'
import { ApiResponse } from "../utils/ApiResponse.js";

const registerUser = asyncHandler( async (req, res) => {
   // get user detail from frontend
   //validation - not empty
   // check if user already exits - username, email
   // check for image, check for avatar
   // upload them to cloudinary, avatar
   // create user object - create entry ib db
   // remove password and refresh token field from response 
   // check for user creation
   // return res

   const { email, fullName, password, username} = req.body;

   if (
    [fullName, email, password, username].some((field) => field?.trim() === "")
   ) {
      throw new ApiError(400, "All fields are required")
   }

  const existedUser = await User.findOne({
    $or: [{username}, { email }]
   })

   if(existedUser){
     throw new ApiError(409, "User with email or username alredy existed")
   }

   const avatarLocalPath = req.files?.avatar[0]?.path
   const coverImageLocalPath = req.files?.coverImage[0]?.path
   
   if(!avatarLocalPath){
     throw new ApiError(400, "Avatar file is required")
   }

  
   
   const avatar = await uploadOnCloudinary(avatarLocalPath)
   const coverImage = await uploadOnCloudinary(coverImageLocalPath)


   if(!avatar){
      throw new ApiError(400, "Avatar file is required")
   }

  const user = await User.create({
    fullName,
    avatar: avatar.url,
    coverImage: coverImage?.url || "",
    username: username.toLowerCase(),
    email,
    password
   })

   const createdUser = await User.findById(user._id).select(
    "-password -refreshToken"
   )

   if(!createdUser){
      throw new ApiError(500, "Something went wrong while registering user ")
   }

   return res.status(201).json(
    new ApiResponse(200, createdUser, "user registered successfully")
   )


})

export {
    registerUser
}