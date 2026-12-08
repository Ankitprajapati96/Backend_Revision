import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiError.js";
import {User} from '../models/user.model.js'
import {uploadOnCloudinary} from '../utils/cloudinary.js'
import { ApiResponse } from "../utils/ApiResponse.js";
import jwt from 'jsonwebtoken'


const generateAccessAndRefreshTokens = async (userid) => {
    try {
      const user = await User.findById(userid)

      const accessToken = user.generateAccessToken()
      const refreshToken = user.generateRefreshToken()

      user.refreshToken = refreshToken
      await user.save({validateBeforeSave: false})

      return {accessToken, refreshToken}

    } catch (error) {
      throw new ApiError(500, error?.message || "something went wrong while generating access and refresh token")
    }
}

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

const loginUser = asyncHandler(async (req,res) => {
   // req body -> data 
   // username and email
   // find the user
   // password check
   // access and refresh token
   // send cookies


   const {username, password, email} = req.body;

   if (!(username || email)) {
      throw new ApiError(400, "username or emial is required")
   }

   const user = await User.findOne({
      $or: [{username},{email}]
   })

   if (!user) {
      throw new ApiError(404, "user does not exits")
   }

   const isPasswordValid = await user.isPasswordCorrect(password)

   if (!isPasswordValid) {
      throw new ApiError(401, "Invalid user creditials")
   }

   const {accessToken, refreshToken} = await generateAccessAndRefreshTokens(user._id)

   const loggedInUser = await User.findById(user._id).select("-password -refreshToken")

   const options = {
      httpOnly: true,
      secure: true
   }

   return res.status(200)
   .cookie("accessToken", accessToken, options )
   .cookie("refreshToken", refreshToken, options)
   .json(
      new ApiResponse(
         200,
         {
            user: loggedInUser, accessToken, refreshToken
         },
         "User logedIN successfully"
      )
   )

})

const logoutuser = asyncHandler(async (req, res) => {
   await  User.findByIdAndUpdate(
      req.user._id,
      {
         $set: {
            refreshToken: undefined
         }
      },
      {
         new: true
      }
    )

     const options = {
      httpOnly: true,
      secure: true
   }

   return res
   .status(200)
   .clearCookie("accessToken", options)
   .clearCookie("refreshToken", options)
   .json(
      new ApiResponse(200,{}, "User logout successfully ")
   )
})

const refreshAccessToken = asyncHandler(async (req, res) => {
    const incomingRefreshToken = req.cookies.refreshToken || req.body.refreshToken

    if (!incomingRefreshToken) {
        throw new ApiError(401, "unauthorized request")
    }

    try {
        const decodedToken = jwt.verify(
            incomingRefreshToken,
            process.env.REFRESH_TOKEN_SECRET
        )
    
        const user = await User.findById(decodedToken?._id)
    
        if (!user) {
            throw new ApiError(401, "Invalid refresh token")
        }
    
        if (incomingRefreshToken !== user?.refreshToken) {
            throw new ApiError(401, "Refresh token is expired or used")
            
        }
    
        const options = {
            httpOnly: true,
            secure: true
        }
    
        const {accessToken, newRefreshToken} = await generateAccessAndRefereshTokens(user._id)
    
        return res
        .status(200)
        .cookie("accessToken", accessToken, options)
        .cookie("refreshToken", newRefreshToken, options)
        .json(
            new ApiResponse(
                200, 
                {accessToken, refreshToken: newRefreshToken},
                "Access token refreshed"
            )
        )
    } catch (error) {
        throw new ApiError(401, error?.message || "Invalid refresh token")
    }

})

const changeCurrentPassword = asyncHandler(async (req,res) => {
   const {oldPassword, newPassword} = req.body;

   const user = await user.findById(req.user?._id)

   const isPasswordCorrect = await user.isPasswordCorrect(oldPassword)

   if(!isPasswordCorrect){
      throw new ApiError(400, "Invalid old password")
   }

   user.password = newPassword
   await user.save({validateBeforeSave: false})

   return res
   .status(200)
   .json(ApiResponse(200, {}, "Password changed Successfully"))
})

const getCurrentUser = asyncHandler(async (req,res) => {
   return res
   .status(200)
   .json(200, req.user, "current user fetched successfully ")
})

const updateAccountDetail = asyncHandler(async(req,res) => {
   const {fullName, email, } = req.body

   if(!fullName || !email){
      throw new ApiError(400, "All fields are required")
   }

   User.findByIdAndUpdate(
      req.user?._id,
      {
         $set: {
            fullName,
            email,

         }
      },
      {
         new: true
      }
   ).select("-password")

   return res
   .status(200)
   .json(new ApiResponse(200, user, "Account details Updated succcessfully"))
})

const updateUserAvatar = asyncHandler(async(req,res) => {
   const avatarLocalPath = req.file?.path

   if(!avatarLocalPath){
      throw new ApiError(400, "Avatar file is missing")
   }

  const avatar =  await uploadOnCloudinary(avatarLocalPath)

  if(!avatar.url){
   throw new ApiError(400, "Error while uploading on avatar")
  }

  const user = User.findByIdAndUpdate(
   req.user?._id,
   {
      $set: {
         avatar: avatar.url
      },
   },
   {
      new: true
   }
  ).select("-password")

  res
  .status(200)
  .json(new ApiRespone(200, user, "Avatar image is updated successfully"))
})

const updateUserCoverImage = asyncHandler(async(req,res) => {
   const coverImageLocalPath = req.file?.path

   if(!coverImageLocalPath){
      throw new ApiError(400, "CoverImage file is missing")
   }

  const coverImage =  await uploadOnCloudinary(coverImageLocalPath)

  if(!coverImage.url){
   throw new ApiError(400, "Error while uploading on coverImage")
  }

  const user = User.findByIdAndUpdate(
   req.user?._id,
   {
      $set: {
         coverImage: coverImage.url
      },
   },
   {
      new: true
   }
  ).select("-password")

  res
  .status(200)
  .json(new ApiResponse(200, user, "Cover image Updated Successfully"))
})



export {
    registerUser,
    loginUser,
    logoutuser,
    refreshAccessToken,
    changeCurrentPassword,
    getCurrentUser,
    updateAccountDetail,
    updateUserAvatar,
    updateUserCoverImage
}