import { getPermissionsForRole } from '../memberships/permissions.js';

export const createWorkspaceController = ({ workspaceService }) => ({
  async create(req, res) {
    const result = await workspaceService.createWorkspace({
      userId: req.user.id,
      ...req.validated.body,
    });

    res.status(201).json({
      success: true,
      data: result,
      requestId: req.id ?? null,
    });
  },

  async listMine(req, res) {
    const workspaces = await workspaceService.listUserWorkspaces({
      userId: req.user.id,
    });

    res.status(200).json({
      success: true,
      data: { workspaces },
      requestId: req.id ?? null,
    });
  },

  async getOne(req, res) {
    res.status(200).json({
      success: true,
      data: {
        workspace: req.workspace,
        membership: {
          ...req.membership,
          permissions: getPermissionsForRole(req.membership.role),
        },
      },
      requestId: req.id ?? null,
    });
  },

  async update(req, res) {
    const workspace = await workspaceService.updateWorkspace({
      workspaceId: req.workspace.id,
      updates: req.validated.body,
    });

    res.status(200).json({
      success: true,
      data: { workspace },
      requestId: req.id ?? null,
    });
  },
});
