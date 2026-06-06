/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { Patient, TargetArea } from './types';
import {
  UserPlus,
  Search,
  Edit2,
  Trash2,
  Download,
  Upload,
  RefreshCw,
  Eye,
  CheckCircle2,
  AlertTriangle,
  X,
  User,
  Bed,
  Calendar,
  FileText,
  ClipboardList,
  ShieldAlert,
  ArrowUpDown,
  ListFilter,
  Building2,
  Phone
} from 'lucide-react';

// Firebase Client SDK Imports and Setup
import { initializeApp } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { 
  getFirestore, 
  collection, 
  doc, 
  onSnapshot, 
  setDoc, 
  deleteDoc, 
  updateDoc, 
  serverTimestamp, 
  writeBatch,
  getDocFromServer
} from 'firebase/firestore';
import firebaseConfig from '../firebase-applet-config.json';

// Initialize Firebase SDK
const app = initializeApp(firebaseConfig);
const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);
const auth = getAuth();

// Standard operational specifications for firestore security rules
enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  }
}

function handleFirestoreError(error: unknown, operationType: OperationType, path: string | null) {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo: auth.currentUser?.providerData?.map(provider => ({
        providerId: provider.providerId,
        email: provider.email,
      })) || []
    },
    operationType,
    path
  };
  console.error('Firestore Error details: ', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

// Simple link test to satisfy Firestore client bootstrap
async function testConnection() {
  try {
    await getDocFromServer(doc(db, 'test', 'connection'));
  } catch (error) {
    if (error instanceof Error && error.message.includes('the client is offline')) {
      console.error("Please check your Firebase configuration or network.");
    }
  }
}
testConnection();

export default function App() {
  // Core state for storing patients list
  const [patients, setPatients] = useState<Patient[]>(() => {
    try {
      const stored = localStorage.getItem('patients_v2');
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.error('Error loading patients from localStorage', e);
    }
    return [];
  });

  // UI state controllers
  const [editingPatientId, setEditingPatientId] = useState<string | null>(null);
  const [selectedPatientId, setSelectedPatientId] = useState<string | null>(null);

  // Auto-scroll selected patient clinical card details into view
  useEffect(() => {
    if (selectedPatientId) {
      setTimeout(() => {
        const element = document.getElementById('patient-details-card');
        if (element) {
          element.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
      }, 100);
    }
  }, [selectedPatientId]);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [filterDoctor, setFilterDoctor] = useState<string>('all');
  const [syncStatus, setSyncStatus] = useState<'idle' | 'syncing' | 'success' | 'error'>('idle');
  const [notification, setNotification] = useState<{ type: 'success' | 'info' | 'error'; message: string } | null>(null);

  // Form Field States
  const [formRadiotherapyId, setFormRadiotherapyId] = useState('');
  const [formName, setFormName] = useState('');
  const [formBedNumber, setFormBedNumber] = useState('');
  const [formGender, setFormGender] = useState('男');
  const [formAge, setFormAge] = useState('');
  const [formDoctor, setFormDoctor] = useState('');
  const [formDiagnosis, setFormDiagnosis] = useState('');
  const [formDepartment, setFormDepartment] = useState('');
  const [formInpatientId, setFormInpatientId] = useState('');
  const [formTechnology, setFormTechnology] = useState('');
  const [formPhoneNumbers, setFormPhoneNumbers] = useState<string[]>(['']);
  const [formCompletedFractions, setFormCompletedFractions] = useState('0');
  const [formTotalFractions, setFormTotalFractions] = useState('0');
  
  // Dynamic Target Area rows in form
  const [formTargetAreas, setFormTargetAreas] = useState<{ targetName: string; dosePerSession: string; totalDose: string }[]>([
    { targetName: 'PTV1', dosePerSession: '2.00', totalDose: '60.00' }
  ]);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Connect and real-time synchronize with Firebase Firestore cloud storage
  useEffect(() => {
    // Subscribes live snapshot sequence to patients collection
    const unsubscribeSnapshot = onSnapshot(
      collection(db, 'patients'),
      (snapshot) => {
        // If DB is completely vacant, populate standard placeholder clinical cards
        if (snapshot.empty) {
          const seeds: any[] = [
            {
              id: 'seed-1',
              radiotherapyId: 'RT-2026-001',
              name: '张建国',
              bedNumber: '03床',
              gender: '男',
              age: '62',
              doctor: '赵医生',
              diagnosis: '右下肺鳞癌 T2N1M0',
              department: '放疗一科',
              inpatientId: 'ZY-2026060101',
              technology: 'VMAT (旋转调强)',
              phoneNumbers: ['13809110001', '0911-2183333'],
              completedFractions: 15,
              totalFractions: 30,
              targetAreas: [
                { targetName: 'PTV-G', dosePerSession: 2.20, totalDose: 66.00 },
                { targetName: 'PTV-C', dosePerSession: 1.80, totalDose: 54.05 }
              ],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            },
            {
              id: 'seed-2',
              radiotherapyId: 'RT-2026-002',
              name: '李美华',
              bedNumber: '12床',
              gender: '女',
              age: '48',
              doctor: '王主任',
              diagnosis: '左侧乳腺癌术后保乳放疗',
              department: '放疗二科',
              inpatientId: 'ZY-2026060112',
              technology: 'IMRT (固定野调强)',
              phoneNumbers: ['13909110012'],
              completedFractions: 5,
              totalFractions: 25,
              targetAreas: [
                { targetName: 'PTV1', dosePerSession: 2.00, totalDose: 50.00 }
              ],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            },
            {
              id: 'seed-3',
              radiotherapyId: 'RT-2026-003',
              name: '王小明',
              bedNumber: '25床',
              gender: '男',
              age: '35',
              doctor: '陈医生',
              diagnosis: '鼻咽癌低分化鳞癌三期',
              department: '放疗一科',
              inpatientId: 'ZY-2026052855',
              technology: 'Tomo (螺旋断层)',
              phoneNumbers: ['13309110055'],
              completedFractions: 28,
              totalFractions: 33,
              targetAreas: [
                { targetName: 'PTVnx', dosePerSession: 2.12, totalDose: 69.96 },
                { targetName: 'PTVnd', dosePerSession: 2.00, totalDose: 66.00 },
                { targetName: 'CTV1', dosePerSession: 1.80, totalDose: 54.00 }
              ],
              createdAt: serverTimestamp(),
              updatedAt: serverTimestamp()
            }
          ];

          seeds.forEach(async (s) => {
            try {
              await setDoc(doc(db, 'patients', s.id), s);
            } catch (err) {
              console.error("Fails seed pre-populate:", err);
            }
          });
          return;
        }

        const list: Patient[] = [];
        snapshot.forEach((docSnap) => {
          const data = docSnap.data();
          // Normalize timestamps to ISO format string
          const createdAtVal = data.createdAt?.toDate 
            ? data.createdAt.toDate().toISOString() 
            : data.createdAt || new Date().toISOString();
          const updatedAtVal = data.updatedAt?.toDate 
            ? data.updatedAt.toDate().toISOString() 
            : data.updatedAt || new Date().toISOString();

          list.push({
            id: docSnap.id,
            radiotherapyId: data.radiotherapyId || '',
            name: data.name || '',
            bedNumber: data.bedNumber || '',
            gender: data.gender || '男',
            age: data.age || '',
            doctor: data.doctor || '',
            diagnosis: data.diagnosis || '',
            department: data.department || '',
            inpatientId: data.inpatientId || '',
            technology: data.technology || '',
            phoneNumbers: data.phoneNumbers || [],
            completedFractions: Number(data.completedFractions || 0),
            totalFractions: Number(data.totalFractions || 0),
            targetAreas: data.targetAreas || [],
            createdAt: createdAtVal,
            updatedAt: updatedAtVal,
          });
        });

        // Filter: sort by latest updated first
        list.sort((a, b) => {
          const timeA = new Date(a.updatedAt).getTime();
          const timeB = new Date(b.updatedAt).getTime();
          return timeB - timeA;
        });

        setPatients(list);
        localStorage.setItem('patients_v2', JSON.stringify(list));
      },
      (error) => {
        handleFirestoreError(error, OperationType.LIST, 'patients');
      }
    );

    return () => {
      unsubscribeSnapshot();
    };
  }, []);

  // Set transient triggers for notifications
  const triggerNotification = (type: 'success' | 'info' | 'error', message: string) => {
    setNotification({ type, message });
    setTimeout(() => {
      setNotification(null);
    }, 4000);
  };

  // Helper to safely format numbers to exactly two decimals in stored representations
  const formatToTwoDecimalNumber = (val: string | number): number => {
    const num = Number(val);
    if (isNaN(num)) return 0.00;
    return Math.round(num * 100) / 100;
  };

  // Add target area row to active form
  const handleAddFormTargetRow = () => {
    setFormTargetAreas(prev => [
      ...prev,
      { targetName: '', dosePerSession: '2.00', totalDose: '50.00' }
    ]);
  };

  // Remove target area row
  const handleRemoveFormTargetRow = (index: number) => {
    if (formTargetAreas.length <= 1) {
      triggerNotification('error', '病人必须保留至少一个放疗靶区！');
      return;
    }
    setFormTargetAreas(prev => prev.filter((_, i) => i !== index));
  };

  // Handle value modifications for dynamic target rows
  const handleFormTargetRowChange = (index: number, field: 'targetName' | 'dosePerSession' | 'totalDose', value: string) => {
    setFormTargetAreas(prev => {
      const copy = [...prev];
      copy[index] = { ...copy[index], [field]: value };
      return copy;
    });
  };

  // Handle Edit Action of patient - Load all attributes to fill back controls
  const handleEditPatient = (p: Patient) => {
    setEditingPatientId(p.id);
    setFormRadiotherapyId(p.radiotherapyId);
    setFormName(p.name);
    setFormBedNumber(p.bedNumber || '');
    setFormGender(p.gender);
    setFormAge(p.age);
    setFormDoctor(p.doctor);
    setFormDiagnosis(p.diagnosis);
    setFormDepartment(p.department || '');
    setFormInpatientId(p.inpatientId || '');
    setFormTechnology(p.technology || '');
    setFormPhoneNumbers(p.phoneNumbers && p.phoneNumbers.length > 0 ? [...p.phoneNumbers] : ['']);
    setFormCompletedFractions(String(p.completedFractions || 0));
    setFormTotalFractions(String(p.totalFractions || 0));
    
    // Map existing numbers back to form numeric strings (ensuring nice 2-decimal display format)
    const areas = p.targetAreas && p.targetAreas.length > 0 
      ? p.targetAreas.map(t => ({
          targetName: t.targetName,
          dosePerSession: Number(t.dosePerSession).toFixed(2),
          totalDose: Number(t.totalDose).toFixed(2)
        }))
      : [{ targetName: 'PTV1', dosePerSession: '2.00', totalDose: '60.00' }];
    
    setFormTargetAreas(areas);
    
    // Smooth scroll back to form view
    window.scrollTo({ top: 0, behavior: 'smooth' });
    triggerNotification('info', `已成功回填并编辑病人：${p.name}`);
  };

  // Handle Form Reset and clearance
  const resetFormFields = () => {
    setEditingPatientId(null);
    setFormRadiotherapyId('');
    setFormName('');
    setFormBedNumber('');
    setFormGender('男');
    setFormAge('');
    setFormDoctor('');
    setFormDiagnosis('');
    setFormDepartment('');
    setFormInpatientId('');
    setFormTechnology('');
    setFormPhoneNumbers(['']);
    setFormCompletedFractions('0');
    setFormTotalFractions('0');
    setFormTargetAreas([
      { targetName: 'PTV1', dosePerSession: '2.00', totalDose: '60.00' }
    ]);
  };

  // Submitting patient form (Creates new or overwrites existing records in Firebase database)
  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!formRadiotherapyId.trim() || !formName.trim()) {
      triggerNotification('error', '放疗号和病人姓名属于必填项！');
      return;
    }

    // Format all dynamic target area inputs strictly to two decimal formats
    const parsedTargetAreas = formTargetAreas.map(t => ({
      targetName: t.targetName.trim() || '未命名靶区',
      dosePerSession: formatToTwoDecimalNumber(t.dosePerSession),
      totalDose: formatToTwoDecimalNumber(t.totalDose)
    }));

    const sanitizedPhones = formPhoneNumbers.map(ph => ph.trim()).filter(ph => !!ph);
    const completedFrac = Math.max(0, parseInt(formCompletedFractions) || 0);
    const totalFrac = Math.max(0, parseInt(formTotalFractions) || 0);

    if (editingPatientId) {
      // OVERWRITE MODE - update target object in Firestore
      try {
        const updatedDoc = {
          id: editingPatientId,
          radiotherapyId: formRadiotherapyId.trim(),
          name: formName.trim(),
          bedNumber: formBedNumber.trim(),
          gender: formGender,
          age: formAge.trim(),
          doctor: formDoctor.trim(),
          diagnosis: formDiagnosis.trim(),
          department: formDepartment.trim(),
          inpatientId: formInpatientId.trim(),
          technology: formTechnology.trim(),
          phoneNumbers: sanitizedPhones,
          completedFractions: completedFrac,
          totalFractions: totalFrac,
          targetAreas: parsedTargetAreas,
          updatedAt: serverTimestamp()
        };
        await updateDoc(doc(db, 'patients', editingPatientId), updatedDoc);
        triggerNotification('success', `病人 [${formName.trim()}] 的信息及靶区已实时云端同步修改！`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `patients/${editingPatientId}`);
        triggerNotification('error', '云修改提交异常，请稍后检查网络。');
      }
    } else {
      // CHECK DUPLICATE RADIOTHERAPY ID
      const isDuplicate = patients.some(p => p.radiotherapyId.trim().toLowerCase() === formRadiotherapyId.trim().toLowerCase());
      if (isDuplicate) {
        if (!confirm(`检测到放疗号 [${formRadiotherapyId}] 已经登记。您确定要登记一个新的同号病例吗？`)) {
          return;
        }
      }

      // ADD NEW RECORD MODE - save to Firestore
      try {
        const pId = doc(collection(db, 'patients')).id;
        const newPatientDoc = {
          id: pId,
          radiotherapyId: formRadiotherapyId.trim(),
          name: formName.trim(),
          bedNumber: formBedNumber.trim(),
          gender: formGender,
          age: formAge.trim(),
          doctor: formDoctor.trim(),
          diagnosis: formDiagnosis.trim(),
          department: formDepartment.trim(),
          inpatientId: formInpatientId.trim(),
          technology: formTechnology.trim(),
          phoneNumbers: sanitizedPhones,
          completedFractions: completedFrac,
          totalFractions: totalFrac,
          targetAreas: parsedTargetAreas,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        };
        await setDoc(doc(db, 'patients', pId), newPatientDoc);
        triggerNotification('success', `放疗新病人 [${formName.trim()}] 登记建档成功，已实时云同步！`);
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, 'patients');
        triggerNotification('error', '病案云端存放发生异常，请重试。');
      }
    }

    resetFormFields();
  };

  // Delete Patient Record Action
  const handleDeletePatient = async (patientId: string, name: string) => {
    if (confirm(`警告：您确定要永久删除放疗病人 [${name}] 的所有病历及全部靶区剂量档案吗？此操作无法撤销。`)) {
      try {
        await deleteDoc(doc(db, 'patients', patientId));
        if (selectedPatientId === patientId) {
          setSelectedPatientId(null);
        }
        triggerNotification('success', `放疗记录 [${name}] 已从云端彻底删除。`);
      } catch (error) {
        handleFirestoreError(error, OperationType.DELETE, `patients/${patientId}`);
        triggerNotification('error', '云端删除发生异常，请重试。');
      }
    }
  };

  // Filter & Search computation matrix (supporting Bed Number index lookup)
  const filteredPatients = useMemo(() => {
    return patients.filter(p => {
      const q = searchQuery.toLowerCase().trim();
      const matchQuery = !q ? true : (
        p.name.toLowerCase().includes(q) ||
        p.radiotherapyId.toLowerCase().includes(q) ||
        (p.bedNumber && p.bedNumber.toLowerCase().includes(q)) ||
        (p.inpatientId && p.inpatientId.toLowerCase().includes(q)) ||
        (p.technology && p.technology.toLowerCase().includes(q)) ||
        p.doctor.toLowerCase().includes(q) ||
        p.diagnosis.toLowerCase().includes(q) ||
        (p.department && p.department.toLowerCase().includes(q)) ||
        (p.phoneNumbers && p.phoneNumbers.some(ph => ph.toLowerCase().includes(q))) ||
        p.targetAreas.some(t => t.targetName.toLowerCase().includes(q))
      );

      const matchDoctor = filterDoctor === 'all' ? true : p.doctor === filterDoctor;

      return matchQuery && matchDoctor;
    });
  }, [patients, searchQuery, filterDoctor]);

  // Aggregate Doctors for Filter dropdown
  const uniqueDoctors = useMemo(() => {
    const list = patients.map(p => p.doctor).filter(d => !!d.trim());
    return Array.from(new Set(list));
  }, [patients]);

  // Export Patients Database to backup JSON file (导出功能)
  const handleExportData = () => {
    try {
      const payloadString = JSON.stringify(patients, null, 2);
      const blob = new Blob([payloadString], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `放疗中心病人管理系统备份_${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      triggerNotification('success', '全量病例剂量数据导出成功！请妥善保存该备份文件。');
    } catch (e) {
      triggerNotification('error', '导出过程出现错误，请检查设备权限。');
    }
  };

  // Import JSON back into memory and sync live to cloud database
  const handleImportData = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const text = event.target?.result as string;
        const parsed = JSON.parse(text);

        if (Array.isArray(parsed)) {
          // Perform basic validation to guarantee patients schemas match
          const isValid = parsed.every(p => p.radiotherapyId && p.name && Array.isArray(p.targetAreas));
          if (!isValid) {
            alert('文件格式错误或必要字段缺失！请选用本系统生成的备份JSON文件。');
            return;
          }

          if (confirm(`检测到 ${parsed.length} 条放疗记录。是否合并并同步到云数据库中？`)) {
            const batchImport = async () => {
              try {
                triggerNotification('info', `正在将 ${parsed.length} 条数据同步至云端...`);
                for (const item of parsed) {
                  // Check if patient already exists in local synchronized state by radiotherapyId or ID
                  const existingPatient = patients.find(p => p.id === item.id || p.radiotherapyId === String(item.radiotherapyId || '').trim());
                  const isUpdate = !!existingPatient;
                  const pId = existingPatient ? existingPatient.id : (item.id || doc(collection(db, 'patients')).id);
                  
                  const parsedTargetAreas = (item.targetAreas || []).map((t: any) => ({
                    targetName: String(t.targetName || '未命名靶区').trim(),
                    dosePerSession: Number(t.dosePerSession || 0),
                    totalDose: Number(t.totalDose || 0)
                  }));

                   const cleanItem: any = {
                    id: pId,
                    radiotherapyId: String(item.radiotherapyId || '').trim(),
                    name: String(item.name || '').trim(),
                    bedNumber: String(item.bedNumber || '').trim(),
                    gender: String(item.gender || '男').trim(),
                    age: String(item.age || '').trim(),
                    doctor: String(item.doctor || '').trim(),
                    diagnosis: String(item.diagnosis || '').trim(),
                    department: String(item.department || '').trim(),
                    inpatientId: String(item.inpatientId || '').trim(),
                    technology: String(item.technology || '').trim(),
                    phoneNumbers: Array.isArray(item.phoneNumbers) ? item.phoneNumbers : (item.phoneNumber ? [String(item.phoneNumber)] : []),
                    completedFractions: Number(item.completedFractions || 0),
                    totalFractions: Number(item.totalFractions || 0),
                    targetAreas: parsedTargetAreas,
                    updatedAt: serverTimestamp()
                  };
                  
                  if (isUpdate) {
                    await updateDoc(doc(db, 'patients', pId), cleanItem);
                  } else {
                    cleanItem.createdAt = serverTimestamp();
                    await setDoc(doc(db, 'patients', pId), cleanItem);
                  }
                }
                triggerNotification('success', `成功同步并合并了 ${parsed.length} 例导入的放疗病例及剂量。`);
              } catch (error) {
                console.error("Batch import failure", error);
                handleFirestoreError(error, OperationType.WRITE, 'patients');
                triggerNotification('error', '同步云端部分病例出现异常，请确认网络连接。');
              }
            };
            batchImport();
          }
        } else {
          alert('数据根结构必须为标准 JSON 数组文件。');
        }
      } catch (err) {
        alert('文件解析崩溃！请确保这是一个有效的文本JSON格式文件。');
      }
    };
    reader.readAsText(file);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const activeSelectedPatient = useMemo(() => {
    return patients.find(p => p.id === selectedPatientId) || null;
  }, [patients, selectedPatientId]);

  return (
    <div className="min-h-screen w-full bg-slate-50 text-slate-800 font-sans antialiased">
      {/* Top Professional Hospital Clinical Banner */}
      <nav id="header-bar" className="bg-gradient-to-r from-blue-700 via-sky-700 to-indigo-800 shadow-lg text-white sticky top-0 z-10 px-4 py-3 md:px-8 flex flex-col sm:flex-row justify-between items-center gap-3">
        <div className="flex items-center gap-3">
          <div className="bg-white/10 p-2 rounded-lg border border-white/20">
            <ClipboardList className="w-6 h-6 text-cyan-200" />
          </div>
          <div>
            <h1 className="text-xl md:text-2xl font-bold tracking-tight">
              放疗中心病人信息及靶区剂量管理系统
            </h1>
            <p className="text-xs text-slate-200 font-mono tracking-wide">
              Radiation Therapy Dose Management Platform <span className="text-cyan-300">v2.4 (Clinical)</span>
            </p>
          </div>
        </div>

        {/* Database Quick Actions Station */}
        <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
          {/* Real-time Dynamic Cloud Synchronizer */}
          <button
            onClick={() => {
              triggerNotification('info', '延安市人民医院放疗云数据库正处于全时智能双向实时同步状态！');
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-950/40 text-emerald-300 text-xs font-semibold cursor-pointer transition-all hover:bg-emerald-900/40"
            title="全双向实时同步安全激活中"
          >
            <span className="inline-block w-2 bg-emerald-400 h-2 rounded-full animate-pulse mr-1"></span>
            <span>实时云同步已激活</span>
          </button>

          {/* Backup export button */}
          <button
            onClick={handleExportData}
            className="flex items-center gap-1.5 bg-sky-600 border border-sky-500 hover:bg-sky-500 text-white px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all active:scale-95 shadow-sm"
            title="导出当前本地存储的离线数据"
          >
            <Download className="w-3.5 h-3.5" />
            导出数据
          </button>

          {/* Backup import trigger */}
          <button
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition-all active:scale-95"
            title="读取JSON批量病案备份"
          >
            <Upload className="w-3.5 h-3.5" />
            导入备份
          </button>
          
          <input
            type="file"
            ref={fileInputRef}
            onChange={handleImportData}
            accept=".json"
            className="hidden"
          />
        </div>
      </nav>

      {/* Embedded Real-time Top Notification banners */}
      {notification && (
        <div id="toast-banner" className={`sticky top-[64px] z-20 w-full px-6 py-2 text-center text-sm font-semibold transition-all shadow-md flex items-center justify-center gap-2 ${
          notification.type === 'success'
            ? 'bg-emerald-600 text-white'
            : notification.type === 'error'
            ? 'bg-red-600 text-white'
            : 'bg-indigo-600 text-white'
        }`}>
          {notification.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-100" />
          ) : (
            <AlertTriangle className="w-4 h-4 text-yellow-100" />
          )}
          <span>{notification.message}</span>
        </div>
      )}

      {/* CLINICAL CORE PANEL LAYOUT */}
      <main className="max-w-7xl mx-auto px-4 md:px-8 py-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* LEFT COLUMN: REGISTRATION AND TARGET AREA EDITOR FIELD (FORM CONTAINER) */}
        <div id="form-container" className="lg:col-span-4 bg-white border border-slate-200 rounded-xl shadow-md p-5 flex flex-col gap-5 order-2 lg:order-1">
          <div className="border-b border-slate-100 pb-3 flex justify-between items-center">
            <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
              <UserPlus className="w-5 h-5 text-blue-600" />
              {editingPatientId ? (
                <span className="text-amber-600">编辑放疗病案治疗表</span>
              ) : (
                <span className="text-blue-700">录入新病人及靶区剂量</span>
              )}
            </h2>
            {editingPatientId && (
              <button
                onClick={resetFormFields}
                className="text-xs font-semibold text-slate-400 hover:text-slate-600 flex items-center gap-1 bg-slate-100 px-2 py-1 rounded cursor-pointer"
              >
                取消修改
              </button>
            )}
          </div>

          <form onSubmit={handleFormSubmit} className="flex flex-col gap-4">
            {/* 放疗号 & 住院号 Dual identifiers */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {/* 放疗号 Radiotherapy ID */}
              <div className="flex flex-col gap-1">
                <label htmlFor="reg-rt-id" className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  放疗号 <span className="text-red-500">*</span>
                </label>
                <input
                  id="reg-rt-id"
                  type="text"
                  value={formRadiotherapyId}
                  onChange={(e) => setFormRadiotherapyId(e.target.value)}
                  placeholder="RT-2026-###"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {/* 住院号 Inpatient ID */}
              <div className="flex flex-col gap-1">
                <label htmlFor="reg-inpatient" className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  住院号
                </label>
                <input
                  id="reg-inpatient"
                  type="text"
                  value={formInpatientId}
                  onChange={(e) => setFormInpatientId(e.target.value)}
                  placeholder="ZY-##########"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Row structure for Name, Bed Number */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              {/* Patient Name 姓名 */}
              <div className="flex flex-col gap-1">
                <label htmlFor="reg-name" className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  姓名 <span className="text-red-500">*</span>
                </label>
                <input
                  id="reg-name"
                  type="text"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  placeholder="病人姓名"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                  required
                />
              </div>

              {/* Bed Number 床号 (NEW ACCORDING TO REQUIREMENT 1) */}
              <div className="flex flex-col gap-1">
                <label htmlFor="reg-bed" className="text-xs font-bold text-slate-600 uppercase tracking-wider flex items-center gap-1">
                  <Bed className="w-3 h-3 text-sky-600" /> 床号
                </label>
                <input
                  id="reg-bed"
                  type="text"
                  value={formBedNumber}
                  onChange={(e) => setFormBedNumber(e.target.value)}
                  placeholder="12床 等"
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Row structure for Gender, Age */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="reg-gender" className="text-xs font-bold text-slate-600 uppercase tracking-wider">性 别</label>
                <select
                  id="reg-gender"
                  value={formGender}
                  onChange={(e) => setFormGender(e.target.value)}
                  className="w-full px-2 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                >
                  <option value="男">男</option>
                  <option value="女">女</option>
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="reg-age" className="text-xs font-bold text-slate-600 uppercase tracking-wider">年 龄</label>
                <input
                  id="reg-age"
                  type="number"
                  value={formAge}
                  onChange={(e) => setFormAge(e.target.value)}
                  placeholder="岁"
                  className="w-full px-2 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Row structure for Doctor, Department */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
              <div className="flex flex-col gap-1">
                <label htmlFor="reg-doctor" className="text-xs font-bold text-slate-600 uppercase tracking-wider">主管医生</label>
                <input
                  id="reg-doctor"
                  type="text"
                  value={formDoctor}
                  onChange={(e) => setFormDoctor(e.target.value)}
                  placeholder="医生姓名"
                  className="w-full px-2 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="reg-department" className="text-xs font-bold text-slate-600 uppercase tracking-wider">科室</label>
                <input
                  id="reg-department"
                  type="text"
                  value={formDepartment}
                  onChange={(e) => setFormDepartment(e.target.value)}
                  placeholder="例如: 放疗一科"
                  className="w-full px-2 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* 技术手段 Technology */}
            <div className="flex flex-col gap-1">
              <label htmlFor="reg-technology" className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                技术手段
              </label>
              <div className="flex gap-2">
                <select
                  value={formTechnology}
                  onChange={(e) => setFormTechnology(e.target.value)}
                  className="px-2.5 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">快捷选择...</option>
                  <option value="IMRT (调强放疗)">IMRT (调强)</option>
                  <option value="VMAT (旋转调强)">VMAT (旋转)</option>
                  <option value="SBRT (立体定向)">SBRT (立体定向)</option>
                  <option value="3D-CRT (三维适形)">3D-CRT (三维适形)</option>
                  <option value="Tomo (螺旋断层)">Tomo (螺旋断层)</option>
                </select>
                <input
                  id="reg-technology"
                  type="text"
                  value={formTechnology}
                  onChange={(e) => setFormTechnology(e.target.value)}
                  placeholder="例如: VMAT"
                  className="flex-1 px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Phone numbers section with add option */}
            <div className="flex flex-col gap-1 border-t border-slate-100 pt-2.5">
              <span className="text-xs font-bold text-slate-600 uppercase tracking-wider flex justify-between items-center">
                <span>电话号码</span>
                <button
                  type="button"
                  onClick={() => setFormPhoneNumbers(prev => [...prev, ''])}
                  className="text-[10px] text-blue-600 hover:text-blue-850 font-extrabold hover:underline cursor-pointer"
                >
                  ＋增加附加号码
                </button>
              </span>
              <div className="flex flex-col gap-2 max-h-[120px] overflow-y-auto pr-1">
                {formPhoneNumbers.map((phone, phIdx) => (
                  <div key={phIdx} className="flex gap-1.5 items-center">
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => {
                        const copy = [...formPhoneNumbers];
                        copy[phIdx] = e.target.value;
                        setFormPhoneNumbers(copy);
                      }}
                      placeholder={`电话号码 ${phIdx + 1}`}
                      className="flex-1 px-3 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                    />
                    {formPhoneNumbers.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setFormPhoneNumbers(prev => prev.filter((_, idx) => idx !== phIdx))}
                        className="text-red-500 hover:text-red-700 text-xs font-semibold px-2 py-1 bg-red-50 hover:bg-red-100 border border-slate-200 rounded-md cursor-pointer"
                        title="删除当前号码"
                      >
                        删除
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* fractions tracking progress input fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4 border-t border-slate-100 pt-3">
              <div className="flex flex-col gap-1">
                <label htmlFor="reg-comp-frac" className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                  已治疗次数
                </label>
                <input
                  id="reg-comp-frac"
                  type="number"
                  min="0"
                  value={formCompletedFractions}
                  onChange={(e) => setFormCompletedFractions(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>

              <div className="flex flex-col gap-1">
                <label htmlFor="reg-tot-frac" className="text-xs font-bold text-slate-600 uppercase tracking-wider flex justify-between items-center">
                  <span>计划总次数</span>
                  <button
                    type="button"
                    onClick={() => {
                      let maxEst = 0;
                      formTargetAreas.forEach(area => {
                        const dPer = Number(area.dosePerSession);
                        const dT = Number(area.totalDose);
                        if (dPer > 0) {
                          maxEst = Math.max(maxEst, Math.ceil(dT / dPer));
                        }
                      });
                      if (maxEst > 0) {
                        setFormTotalFractions(String(maxEst));
                        triggerNotification('info', `计划治疗次数已按最大分割估算为: ${maxEst} 次`);
                      } else {
                        triggerNotification('info', `请先输入放疗靶区的单次剂量和总剂量！`);
                      }
                    }}
                    className="text-[10px] text-indigo-600 hover:underline cursor-pointer"
                    title="根据剂量与分割自动推算"
                  >
                    自动推算
                  </button>
                </label>
                <input
                  id="reg-tot-frac"
                  type="number"
                  min="0"
                  value={formTotalFractions}
                  onChange={(e) => setFormTotalFractions(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {/* Diagnosis (诊断) */}
            <div className="flex flex-col gap-1">
              <label htmlFor="reg-diagnosis" className="text-xs font-bold text-slate-600 uppercase tracking-wider">临床诊断描述</label>
              <textarea
                id="reg-diagnosis"
                value={formDiagnosis}
                onChange={(e) => setFormDiagnosis(e.target.value)}
                placeholder="例如: 鳞状细胞癌、解剖部位等"
                rows={2}
                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
              />
            </div>

            {/* TARGET AREA DYNAMIC SUITE (New Target Area sub module, REQUIREMENT 2 & 3) */}
            <div className="border-t border-slate-100 pt-3 flex flex-col gap-2">
              <div className="flex justify-between items-center">
                <span className="text-xs font-extrabold text-slate-700 tracking-wider uppercase block">
                  靶区剂量管理 ({formTargetAreas.length})
                </span>
                {/* Dynamically append custom target rows */}
                <button
                  type="button"
                  onClick={handleAddFormTargetRow}
                  className="text-xs font-bold text-emerald-700 hover:text-emerald-800 flex items-center gap-1 cursor-pointer hover:underline"
                >
                  ＋新增靶区
                </button>
              </div>

              {/* Dynamic Target Area Rows */}
              <div className="max-h-[220px] overflow-y-auto pr-1 flex flex-col gap-3 border border-slate-150 p-2 rounded-lg bg-slate-50/55 scrollbar-thin">
                {formTargetAreas.map((row, index) => (
                  <div key={index} className="bg-white border border-slate-200/80 p-2.5 rounded-lg shadow-sm flex flex-col gap-2 relative">
                    <div className="flex justify-between items-center">
                      <span className="text-[10px] font-bold text-slate-400">靶区 #{index + 1}</span>
                      {formTargetAreas.length > 1 && (
                        <button
                          type="button"
                          onClick={() => handleRemoveFormTargetRow(index)}
                          className="text-[10px] text-red-500 hover:text-red-700 font-bold transition-all hover:bg-red-50 px-1 rounded"
                          title="删除当前行"
                        >
                          删除此靶区
                        </button>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2">
                      {/* Name specification */}
                      <div className="col-span-2">
                        <input
                          type="text"
                          value={row.targetName}
                          onChange={(e) => handleFormTargetRowChange(index, 'targetName', e.target.value)}
                          placeholder="靶区名称 (如 PTV1, GTVhd)"
                          className="w-full px-2 py-1.5 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          required
                        />
                      </div>

                      {/* Dose Per Session (单次剂量 - step 0.01 REQUIREMENT 3) */}
                      <div>
                        <label className="text-[10px] font-medium text-slate-500 block mb-0.5">单次剂量 (Gy)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={row.dosePerSession}
                          onChange={(e) => handleFormTargetRowChange(index, 'dosePerSession', e.target.value)}
                          placeholder="Gy"
                          className="w-full px-2 py-1 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          required
                        />
                      </div>

                      {/* Total Dose (总剂量 - step 0.01 REQUIREMENT 3) */}
                      <div>
                        <label className="text-[10px] font-medium text-slate-500 block mb-0.5">总剂量 (Gy)</label>
                        <input
                          type="number"
                          step="0.01"
                          value={row.totalDose}
                          onChange={(e) => handleFormTargetRowChange(index, 'totalDose', e.target.value)}
                          placeholder="Gy"
                          className="w-full px-2 py-1 border border-slate-300 rounded text-xs focus:ring-1 focus:ring-blue-500 focus:outline-none"
                          required
                        />
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Save Buttons */}
            <button
              type="submit"
              className={`w-full py-2.5 rounded-lg font-bold text-white text-sm tracking-wide transition-all active:scale-[0.98] shadow-md hover:shadow-lg cursor-pointer ${
                editingPatientId
                  ? 'bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500'
                  : 'bg-gradient-to-r from-blue-600 to-indigo-700 hover:from-blue-500 hover:to-indigo-600'
              }`}
            >
              {editingPatientId ? '确认提交修改 (保存覆盖)' : '登记病人并归档剂量(SAVE)'}
            </button>
          </form>
        </div>

        {/* RIGHT COLUMN: SEARCH FILTER MATRIX & PATIENTS INDEX LISTS */}
        <div className="lg:col-span-8 flex flex-col gap-6">
          {/* SEARCH FILTERS CONTROLLERS BAR */}
          <section id="filters-panel" className="bg-white border border-slate-200 rounded-xl shadow-md p-5 flex flex-col gap-4">
            <div className="flex flex-col md:flex-row gap-3 items-center justify-between">
              <h3 className="text-slate-800 font-bold text-md flex items-center gap-1.5 self-start">
                <ListFilter className="w-4 h-4 text-blue-600" />
                <span>检索与筛选数据库</span>
              </h3>
              
              <div className="text-xs text-slate-400 font-mono self-end">
                登记总数: {patients.length} 例 | 检索匹配: {filteredPatients.length} 例
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              {/* Universal Match Box */}
              <div className="md:col-span-8 relative">
                <Search className="w-4 h-4 absolute left-3 top-3 text-slate-400" />
                <input
                  type="text"
                  placeholder="按 姓名 / 放疗号 / 床号 / 主管医生 / 靶区 模糊检索..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-full pl-9 pr-4 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-blue-500"
                />
                {searchQuery && (
                  <button
                    onClick={() => setSearchQuery('')}
                    className="absolute right-3 top-3.5 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>

              {/* Doctor filter specification menu */}
              <div className="md:col-span-4 select-none">
                <select
                  value={filterDoctor}
                  onChange={(e) => setFilterDoctor(e.target.value)}
                  className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-slate-700"
                >
                  <option value="all">所有主管医生 (全部)</option>
                  {uniqueDoctors.map(doc => (
                    <option key={doc} value={doc}>{doc}</option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          {/* ACTIVE DISPATCH PATIENT LIST TABLE */}
          <section id="table-box" className="bg-white border border-slate-200 rounded-xl shadow-md overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 py-3 px-4 flex justify-between items-center flex-wrap gap-2">
              <span className="font-bold text-slate-700 text-sm">放疗患者及剂量汇总档案(CLINICAL ROWS)</span>
              
              {/* Reset Search Filters Shortcut */}
              {(searchQuery || filterDoctor !== 'all') && (
                <button
                  onClick={() => {
                    setSearchQuery('');
                    setFilterDoctor('all');
                  }}
                  className="text-xs text-blue-600 hover:text-blue-800 hover:underline font-bold bg-white px-2 py-1 border border-blue-200 rounded cursor-pointer"
                >
                  清除检索过滤
                </button>
              )}
            </div>

            {filteredPatients.length === 0 ? (
              <div className="p-8 text-center flex flex-col items-center justify-center gap-3">
                <ShieldAlert className="w-10 h-10 text-slate-300" />
                <div>
                  <h4 className="text-slate-700 font-bold">没有查找到匹配的放疗病案</h4>
                  <p className="text-xs text-slate-400 mt-1">请尝试修改您的查询输入或者点击左侧注册登记新病例。</p>
                </div>
              </div>
            ) : (
              <>
                {/* Mobile scroll indicator bar */}
                <div className="bg-blue-50/70 text-blue-700 text-[11px] px-4 py-1.5 font-medium flex items-center justify-between sm:hidden border-b border-blue-100 select-none">
                  <span className="flex items-center gap-1">
                    <span className="inline-block animate-bounce font-bold">←</span> 
                    左右拖拽或滑动可查看表格右侧隐藏栏目 
                    <span className="inline-block animate-bounce font-bold">→</span>
                  </span>
                </div>
                <div className="overflow-x-auto w-full">
                <table className="w-full border-collapse text-left text-sm text-slate-700 min-w-[700px]">
                  <thead>
                    <tr className="bg-slate-100 text-slate-650 text-xs font-extrabold uppercase border-b border-slate-200 select-none">
                      <th className="py-3 px-4">放疗号</th>
                      <th className="py-3 px-4">科室 / 床号</th>
                      <th className="py-3 px-4">姓名 / 住院号</th>
                      <th className="py-3 px-4">性别 / 年龄</th>
                      <th className="py-3 px-4">主管医生</th>
                      <th className="py-3 px-4">技术 / 进度</th>
                      <th className="py-3 px-3">靶区数</th>
                      <th className="py-3 px-4 text-center">操作指令</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-medium">
                    {filteredPatients.map(p => (
                      <tr
                        key={p.id}
                        className={`hover:bg-slate-50/80 transition-all ${
                          selectedPatientId === p.id 
                            ? 'bg-blue-50/50 border-l-2 border-l-blue-600' 
                            : ''
                        }`}
                      >
                        {/* Radiotherapy ID Field */}
                        <td className="py-3.5 px-4 font-mono text-xs font-semibold text-slate-600 select-all">
                          {p.radiotherapyId}
                        </td>

                        {/* Location (Department / Bed Number) */}
                        <td className="py-3.5 px-4 text-xs font-medium">
                          <div className="flex flex-col gap-0.5">
                            {p.department ? (
                              <span className="text-slate-700 font-semibold">{p.department}</span>
                            ) : (
                              <span className="text-slate-400 italic">未指定科室</span>
                            )}
                            {p.bedNumber ? (
                              <span className="inline-flex items-center gap-0.5 text-[10px] bg-sky-50 text-sky-700 border border-sky-100 font-bold px-1.5 py-0.2 rounded-full w-fit">
                                <Bed className="w-2.5 h-2.5" />
                                {p.bedNumber}
                              </span>
                            ) : (
                              <span className="text-slate-400 text-[10px] italic">未指定床号</span>
                            )}
                          </div>
                        </td>

                         {/* Name & Inpatient ID Field */}
                        <td className="py-3.5 px-4 font-medium text-xs">
                          <div className="font-bold text-slate-900 text-sm">{p.name}</div>
                          {p.inpatientId ? (
                            <span className="block text-[10px] text-slate-500 font-mono mt-0.5" title="患者入院号">
                              住院号: {p.inpatientId}
                            </span>
                          ) : (
                            <span className="block text-[10px] text-slate-400 italic mt-0.5">无住院号</span>
                          )}
                        </td>

                        {/* Gender and Age */}
                        <td className="py-3.5 px-4 text-xs text-slate-500">
                          <span className={`px-1.5 py-0.5 rounded text-[11px] mr-1.5 font-bold ${
                            p.gender === '男' 
                              ? 'bg-blue-100 text-blue-700' 
                              : 'bg-rose-100 text-rose-700'
                          }`}>
                            {p.gender}
                          </span>
                          <span>{p.age || '?'} 岁</span>
                        </td>

                        {/* Doctor Field */}
                        <td className="py-3.5 px-4 text-slate-800 text-xs">
                          {p.doctor ? (
                            <span className="bg-slate-100 text-slate-700 font-semibold px-2 py-0.5 rounded">
                              {p.doctor}
                            </span>
                          ) : (
                            <span className="text-slate-400 text-xs italic">未指定</span>
                          )}
                        </td>

                        {/* Technology & Treatment Progress Columns */}
                        <td className="py-3.5 px-4 text-xs">
                          <div className="flex flex-col gap-1">
                            {p.technology ? (
                              <span className="text-blue-700 font-extrabold bg-blue-50 border border-blue-100 px-1.5 py-0.2 rounded w-fit text-[10px]">
                                {p.technology}
                              </span>
                            ) : (
                              <span className="text-slate-450 italic text-[10px]">未设技术</span>
                            )}
                            <div className="flex items-center gap-1.5">
                              <span className="font-mono text-[10px] font-bold text-slate-600">
                                {p.completedFractions || 0}/{p.totalFractions || 0}次
                              </span>
                              {p.totalFractions > 0 && (
                                <div className="w-10 bg-slate-200 h-1.5 rounded-full overflow-hidden inline-block" title={`完成度 ${Math.min(100, Math.round(((p.completedFractions || 0) / p.totalFractions) * 100))}%`}>
                                  <div 
                                    className="bg-gradient-to-r from-blue-600 to-indigo-600 h-1.5 transition-all" 
                                    style={{ width: `${Math.min(100, Math.round(((p.completedFractions || 0) / p.totalFractions) * 100))}%` }}
                                  ></div>
                                </div>
                              )}
                            </div>
                          </div>
                        </td>

                        {/* Number of Target Areas (NEW ACCORDING TO REQUIREMENT 5) */}
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span className="inline-flex items-center bg-indigo-50 border border-indigo-100 text-indigo-700 text-xs font-extrabold px-2 py-0.5 rounded">
                            {p.targetAreas ? p.targetAreas.length : 0} 个靶区
                          </span>
                        </td>

                        {/* Action Operations commands */}
                        <td className="py-3.5 px-4 text-center select-none">
                          <div className="flex items-center justify-center gap-2">
                            {/* View detail button */}
                            <button
                              onClick={() => setSelectedPatientId(p.id)}
                              className="text-xs font-semibold text-blue-600 hover:text-blue-900 bg-blue-50 hover:bg-blue-100 p-1.5 rounded transition-all flex items-center gap-1 cursor-pointer"
                              title="点击查看患者放疗卡片和全部靶区详情"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>详情</span>
                            </button>

                            {/* Edit Patient button */}
                            <button
                              onClick={() => handleEditPatient(p)}
                              className="text-xs font-semibold text-amber-500 hover:text-amber-800 bg-amber-50 hover:bg-amber-100 p-1.5 rounded transition-all flex items-center gap-1 cursor-pointer"
                              title="回填至修改表单"
                            >
                              <Edit2 className="w-3.5 h-3.5" />
                              <span>编辑</span>
                            </button>

                            {/* Delete Patient button */}
                            <button
                              onClick={() => handleDeletePatient(p.id, p.name)}
                              className="text-xs font-semibold text-red-500 hover:text-red-800 hover:bg-red-50 p-1.5 rounded transition-all flex items-center gap-1 cursor-pointer"
                              title="彻底删除数据"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                              <span>删除</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              </>
            )}
          </section>

          {/* DYNAMIC SELECTED PATIENT COMPACT DETAILS CARD VIEW (New Detailed Area REQUIREMENT 4) */}
          {activeSelectedPatient && (
            <section id="patient-details-card" className="bg-white border border-blue-200 rounded-xl shadow-lg p-6 relative overflow-hidden transition-all duration-300">
              {/* Highlight background strip banner */}
              <div className="absolute top-0 left-0 w-full h-1.5 bg-gradient-to-r from-blue-500 via-sky-400 to-indigo-600"></div>
              
              {/* Exit button */}
              <button
                onClick={() => setSelectedPatientId(null)}
                className="absolute top-4 right-4 text-slate-400 hover:text-slate-600 bg-slate-100 hover:bg-slate-200 p-1 rounded-full cursor-pointer transition-all"
              >
                <X className="w-4 h-4" />
              </button>

              <div className="flex items-center gap-2 mb-4">
                <span className="text-[11px] bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded font-bold tracking-wider uppercase font-mono">
                  临床用放疗卡片 CLINICAL DETAIL
                </span>
                <span className="text-xs text-slate-400">
                  建档时间: {new Date(activeSelectedPatient.createdAt).toLocaleString()}
                </span>
              </div>

              {/* Patient core descriptors */}
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 p-4 rounded-xl bg-slate-50 border border-slate-150 mb-6 font-medium">
                <div>
                  <span className="text-xs text-slate-400 font-semibold block uppercase">基本信息 (PATIENT)</span>
                  <span className="text-base font-bold text-slate-800 flex items-center gap-1 mt-0.5">
                    <User className="w-4 h-4 text-blue-500" />
                    {activeSelectedPatient.name}
                  </span>
                  <span className="text-xs text-slate-500 mt-1 block">
                    {activeSelectedPatient.gender} | {activeSelectedPatient.age} 岁
                  </span>
                </div>

                <div>
                  <span className="text-xs text-slate-400 font-semibold block uppercase">放疗与住院标识</span>
                  <span className="text-xs text-slate-600 block mt-1 font-mono">
                    <span className="font-bold text-slate-700">放疗号:</span> {activeSelectedPatient.radiotherapyId}
                  </span>
                  {activeSelectedPatient.inpatientId ? (
                    <span className="text-xs text-slate-600 block mt-1 font-mono">
                      <span className="font-bold text-slate-700">住院号:</span> {activeSelectedPatient.inpatientId}
                    </span>
                  ) : (
                    <span className="text-xs text-slate-400 italic block mt-1">无住院号</span>
                  )}
                  <div className="flex gap-1.5 mt-1.5 flex-wrap">
                    {activeSelectedPatient.department && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] bg-teal-50 text-teal-700 border border-teal-200 font-bold px-1.5 py-0.5 rounded">
                        <Building2 className="w-2.5 h-2.5" />
                        {activeSelectedPatient.department}
                      </span>
                    )}
                    {activeSelectedPatient.bedNumber && (
                      <span className="inline-flex items-center gap-0.5 text-[10px] bg-sky-50 text-sky-700 border border-sky-200 font-bold px-1.5 py-0.5 rounded">
                        <Bed className="w-2.5 h-2.5" />
                        {activeSelectedPatient.bedNumber}
                      </span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-xs text-slate-400 font-semibold block uppercase">主管医生 & 放疗技术</span>
                  <span className="text-sm font-bold text-slate-700 mt-1 block">
                    主管医师: <span className="text-slate-900 font-extrabold">{activeSelectedPatient.doctor || '未指定'}</span>
                  </span>
                  <div className="mt-2">
                    {activeSelectedPatient.technology ? (
                      <span className="inline-flex items-center gap-1 text-[11px] bg-indigo-50 text-indigo-700 border border-indigo-200 font-extrabold px-2 py-0.5 rounded">
                        {activeSelectedPatient.technology}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400 italic">未录入技术手段</span>
                    )}
                  </div>
                </div>

                <div>
                  <span className="text-xs text-slate-400 font-semibold block uppercase">联系电话 (PHONES)</span>
                  <div className="flex flex-col gap-1 mt-1.5 max-h-[85px] overflow-y-auto pr-1">
                    {activeSelectedPatient.phoneNumbers && activeSelectedPatient.phoneNumbers.length > 0 ? (
                      activeSelectedPatient.phoneNumbers.map((phone, phIdx) => (
                        <span key={phIdx} className="inline-flex items-center gap-1 text-xs text-slate-700 font-mono bg-white border border-slate-200 px-1.5 py-0.5 rounded w-fit shadow-xs">
                          <Phone className="w-2.5 h-2.5 text-slate-400" />
                          {phone}
                        </span>
                      ))
                    ) : (
                      <span className="text-xs text-slate-400 italic">未留档联系电话</span>
                    )}
                  </div>
                </div>
              </div>

              {/* Treatment Progress Control Area (Dynamic Controls with +1 and -1) */}
              <div className="mb-6 p-4 rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50/40 via-blue-50/20 to-teal-50/10 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs text-slate-500 font-extrabold uppercase tracking-wider block">治疗执行进度 (TREATMENT PROGRESS TRACKER)</span>
                  <div className="flex items-baseline gap-2 mt-1">
                    <span className="text-2xl font-black text-slate-800 font-mono">
                      {activeSelectedPatient.completedFractions || 0}
                    </span>
                    <span className="text-slate-400 font-medium">/</span>
                    <span className="text-base font-bold text-slate-650 font-mono">
                      {activeSelectedPatient.totalFractions || 0}
                    </span>
                    <span className="text-xs text-slate-500 font-medium ml-1">次照射完成</span>
                  </div>
                  
                  {/* Progress bar */}
                  <div className="w-56 h-2 bg-slate-200 rounded-full overflow-hidden mt-2">
                    <div 
                      className="h-full bg-gradient-to-r from-teal-500 to-indigo-600 transition-all duration-300"
                      style={{ 
                        width: `${activeSelectedPatient.totalFractions > 0 
                          ? Math.min(100, Math.round(((activeSelectedPatient.completedFractions || 0) / activeSelectedPatient.totalFractions) * 100)) 
                          : 0}%` 
                      }}
                    ></div>
                  </div>
                </div>

                {/* Incrementor and Decrementor */}
                <div className="flex items-center gap-2 select-none self-end sm:self-center">
                  <button
                    onClick={async () => {
                      const newCount = Math.max(0, (activeSelectedPatient.completedFractions || 0) - 1);
                      try {
                        await updateDoc(doc(db, 'patients', activeSelectedPatient.id), {
                          completedFractions: newCount,
                          updatedAt: serverTimestamp()
                        });
                      } catch (err) {
                        console.error("更新治疗进度失败:", err);
                        alert("云端更新失败，请检查网络连接！");
                      }
                    }}
                    className="cursor-pointer font-bold text-xs px-3 py-2 border border-slate-300 hover:border-slate-400 bg-white hover:bg-slate-50 active:bg-slate-100 rounded-lg text-slate-700 transition-all"
                    title="手动扣减一次照射记录"
                  >
                    -1 次 (扣减)
                  </button>
                  <button
                    onClick={async () => {
                      const newCount = (activeSelectedPatient.completedFractions || 0) + 1;
                      try {
                        await updateDoc(doc(db, 'patients', activeSelectedPatient.id), {
                          completedFractions: newCount,
                          updatedAt: serverTimestamp()
                        });
                      } catch (err) {
                        console.error("更新治疗进度失败:", err);
                        alert("云端更新失败，请检查网络连接！");
                      }
                    }}
                    className="cursor-pointer font-black text-xs px-4 py-2 bg-indigo-600 hover:bg-indigo-700 active:bg-indigo-800 text-white rounded-lg shadow-sm transition-all"
                    title="手动执行记录一次照射"
                  >
                    +1 次 (执行照射)
                  </button>
                </div>
              </div>

              {/* Diagnosis box layout */}
              <div className="mb-6">
                <span className="text-xs text-slate-400 font-semibold uppercase flex items-center gap-1 mb-1">
                  <FileText className="w-3.5 h-3.5 text-blue-500" />
                  临床诊断 (Clinical Diagnosis)
                </span>
                <p className="border border-slate-150 p-3 rounded-lg text-sm text-slate-700 bg-white leading-relaxed">
                  {activeSelectedPatient.diagnosis || '暂无详细书面临床断言描述。'}
                </p>
              </div>

              {/* Core Target Dose Details (NEW ACCORDING TO REQUIREMENT 4) */}
              <div>
                <span className="text-xs font-extrabold text-slate-600 tracking-wider uppercase block mb-3 border-b border-slate-150 pb-1">
                  靶区剂量设计总汇 (TARGET AREAS LISTING)
                </span>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeSelectedPatient.targetAreas && activeSelectedPatient.targetAreas.length > 0 ? (
                    activeSelectedPatient.targetAreas.map((area, sIdx) => {
                      // Calculate session count estimation for reference
                      const sessionEstimate = area.dosePerSession > 0 
                        ? Math.ceil(area.totalDose / area.dosePerSession) 
                        : 0;

                      return (
                        <div key={sIdx} className="border border-slate-200 hover:border-blue-200 transition-all rounded-xl p-4 bg-slate-50/50 flex flex-col gap-2">
                          <div className="flex justify-between items-center bg-indigo-50 px-2.5 py-1 rounded-md border border-indigo-100">
                            <span className="text-xs font-extrabold text-indigo-800">{area.targetName}</span>
                            <span className="text-[10px] text-indigo-500 font-mono">靶区 #{sIdx+1} 计划</span>
                          </div>

                          <div className="grid grid-cols-2 gap-2 text-xs pt-1">
                            <div>
                              <span className="text-slate-400 font-semibold">单次剂量：</span>
                              {/* Decimals formatting exactly to two decimals (Gy) REQUIREMENT 4 */}
                              <span className="font-bold text-slate-800 text-sm font-mono">
                                {Number(area.dosePerSession).toFixed(2)} Gy
                              </span>
                            </div>
                            <div>
                              <span className="text-slate-400 font-semibold">总剂量：</span>
                              {/* Decimals formatting exactly to two decimals (Gy) REQUIREMENT 4 */}
                              <span className="font-bold text-slate-800 text-sm font-mono">
                                {Number(area.totalDose).toFixed(2)} Gy
                              </span>
                            </div>
                          </div>

                          <div className="text-[10px] text-slate-400 border-t border-slate-100 pt-1.5 mt-1 font-mono flex justify-between">
                            <span>推荐分割次数:</span>
                            <span className="font-bold text-slate-600">{sessionEstimate} Fx</span>
                          </div>
                        </div>
                      );
                    })
                  ) : (
                    <div className="col-span-2 text-center py-4 text-xs text-slate-400 italic">
                      未发现配置好的有效放疗物理靶区。
                    </div>
                  )}
                </div>
              </div>
            </section>
          )}
        </div>

      </main>

      {/* Decorative clean footer details */}
      <footer className="mt-16 bg-slate-900 text-slate-400 py-8 text-center text-xs font-mono border-t border-slate-800">
        <p className="max-w-2xl mx-auto px-4 leading-relaxed mb-3">
          免责声明：本产品属于临床放疗病人及物理计划设计的辅助剂量信息卡片记录簿，不具有自主治疗计划运算(TPS)控制功能。在临床决策前必须由具备资质的医学物理师进行实名验证和签字审核。
        </p>
        <p>© 2026 CLINICAL PHYSICS DEPT // CLOUD BACKEND RECOVERY ENGINE</p>
      </footer>
    </div>
  );
}
