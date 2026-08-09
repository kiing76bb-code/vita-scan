/** Raw level file shape: a flat array of voxels on an integer grid. */
export type Voxel = {
  x: number;
  y: number;
  z: number;
  /** CSS hex string, e.g. "#e4572e". Voxels sharing a color share an InstancedMesh. */
  color: string;
};

export type LevelFile = Voxel[];

/** One InstancedMesh worth of cubes — every voxel of a single color. */
export type ColorGroup = {
  color: string;
  /** Global voxel indices belonging to this group, in instance order. */
  members: Uint32Array;
  count: number;
};

export type Level = {
  groups: ColorGroup[];
  /** Centered world positions, indexed by global voxel index. */
  px: Float32Array;
  py: Float32Array;
  pz: Float32Array;
  /** Group index per global voxel index. */
  groupOf: Uint16Array;
  /** Instance slot within its group, per global voxel index. */
  slotOf: Uint32Array;
  total: number;
  /**
   * True worst-case horizontal half-extent over any yaw, measured from the voxels
   * themselves. A bounding sphere would use the box diagonal and badly over-frame
   * anything that is not a filled cube.
   */
  radiusXZ: number;
  /** Vertical half-extent. */
  halfY: number;
  /** Characteristic size, used to scale swarm speed and spawn distance. */
  size: number;
  /** Bounding-sphere radius, for camera zoom limits. */
  radius: number;
};
