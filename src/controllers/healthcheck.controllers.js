import {ApiResponse} from "../utils/api-response.js"
import {asyncHandler} from "../utils/async-handler.js"

//This is one method
// const healthCheck = async (req,res) =>{
//   try {
// const user = await getUserFormDB()
//     res.status(200).json(
//       new ApiResponse(200, {message: "Server is running"})
//     )
//   } catch (error) {

//   }
// }

//This is second way you can write
const healthCheck = asyncHandler(async(req,res) =>{
  res.status(200).json(new ApiResponse(200, {message:"Server is running."}))
})

export {healthCheck}