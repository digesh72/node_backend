import { ApiResponse } from "../utils/api-response.js";
import { ApiError } from "../utils/api-error.js";
import { asyncHandler } from "../utils/async-handler.js";
// import {
//   emailVerificationMailgenContent,
//   forgotPasswordMailgenContent,
//   sendEmail,
// } from "../utils/mail.js";
import crypto from "node:crypto";
import { User } from "../models/user.models.js";
import { Project } from "../models/project.models.js";
import { ProjectMember } from "../models/projectmembers.models.js";
import mongoose from "mongoose";
import { UserRolesEnum } from "../utils/constants.js";

const getProject = asyncHandler(async (req, res) => {
  //test
});

const getProjectById = asyncHandler(async (req, res) => {
  //test
});

const createProject = asyncHandler(async (req, res) => {
  //getting data from frontend
  const { name, description } = req.body;

  //creating and storing data inside the database
  const project = await Project.create({
    name,
    description,
    createdBy: new mongoose.Types.ObjectId(req.user._id),
  });

  //creating project member
  await ProjectMember.create({
    user: new mongoose.Types.ObjectId(req.user._id),
    project: new mongoose.Types.ObjectId(project._id),
    role: UserRolesEnum.ADMIN,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, project, "Project created successfully"));
});

const updateProject = asyncHandler(async (req, res) => {
  //we are taking name and description from the user
  const { name, description } = req.body;

  //throw route we are taking project id
  const { projectId } = req.params;

  //new information is updated inside the database and return new information
  const updatedProject = await Project.findByIdAndUpdate(
    projectId,
    {
      name,
      description,
    },
    {
      after: true,
    },
  );

  if (!updatedProject) {
    throw new ApiError(404, "Project not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, updatedProject, "Project updated successfully"));
});

const deleteProject = asyncHandler(async (req, res) => {
  //this projectId comes from the routes
  const { projectId } = req.params;

  const deleteProject = await Project.findByIdAndDelete(projectId);

  if (!deleteProject) {
    throw new ApiError(404, "Project not found");
  }

  return res
    .status(200)
    .json(200, deleteProject, "Project deleted successfully");
});

const addMembersToProject = asyncHandler(async (req, res) => {
  //test
});

const getProjectMembers = asyncHandler(async (req, res) => {
  //test
});

const updateMemberRole = asyncHandler(async (req, res) => {
  //test
});

const deleteMember = asyncHandler(async (req, res) => {
  //test
});

export {
  getProject,
  getProjectById,
  createProject,
  updateProject,
  deleteProject,
  addMembersToProject,
  getProjectMembers,
  updateMemberRole,
  deleteMember,
};
