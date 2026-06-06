/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface TargetArea {
  targetName: string;
  dosePerSession: number; // Single dose (Gy)
  totalDose: number;      // Total dose (Gy)
}

export interface Patient {
  id: string;             // Unique identifier (UUID or local timestamp)
  radiotherapyId: string; // 放疗号
  name: string;           // 姓名
  bedNumber: string;      // 床号
  gender: string;         // 性别 (男/女)
  age: string;            // 年龄
  doctor: string;         // 主管医生
  diagnosis: string;      // 诊断
  department: string;     // 科室
  inpatientId: string;    // 住院号
  technology: string;     // 技术手段
  phoneNumbers: string[]; // 电话号码
  completedFractions: number; // 治疗进度：已执行次数
  totalFractions: number;     // 治疗进度：计划总次数
  targetAreas: TargetArea[];
  createdAt: string;      // Creation timestamp (ISO string)
  updatedAt: string;      // Last update timestamp (ISO string)
}
