'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import apiClient from '@/lib/api';
import { 
  User, 
  Upload, 
  Bot, 
  Sparkles,
  CheckCircle,
  ChevronRight,
  FileText,
  X,
  Loader2
} from 'lucide-react';

// 身份选项
const roles = [
  { id: 'researcher', name: '科研人员', icon: '🔬', desc: '进行实验研究、数据分析' },
  { id: 'professor', name: '课题负责人', icon: '👨‍🏫', desc: '管理项目、指导团队' },
  { id: 'student', name: '研究生', icon: '🎓', desc: '学习研究方法、完成课题' },
  { id: 'engineer', name: '工程师', icon: '⚙️', desc: '开发工具、部署系统' },
];

// 智能体选项
const agents = [
  {
    id: 'general',
    name: '通用研究助手',
    icon: '🤖',
    desc: '文献综述、实验设计、数据分析',
    skills: ['文献检索', '统计分析', '报告撰写'],
  },
  {
    id: 'biology',
    name: '生物学专家',
    icon: '🧬',
    desc: '分子生物学、蛋白质结构、基因分析',
    skills: ['UniProt', 'PDB', 'BLAST', '序列比对'],
  },
  {
    id: 'ml',
    name: '机器学习专家',
    icon: '🤖',
    desc: '模型训练、超参调优、实验跟踪',
    skills: ['PyTorch', 'TensorFlow', 'AutoML', 'MLOps'],
  },
  {
    id: 'physics',
    name: '物理学专家',
    icon: '⚛️',
    desc: '数值模拟、理论计算、数据可视化',
    skills: ['SciPy', 'SymPy', 'Matplotlib', '数值计算'],
  },
];

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [selectedRole, setSelectedRole] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<File[]>([]);
  const [selectedAgent, setSelectedAgent] = useState('');
  const [isUploading, setIsUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{ [key: string]: number }>({});
  const [error, setError] = useState('');

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      setUploadedFiles(Array.from(e.target.files));
      setError('');
    }
  };

  const handleComplete = async () => {
    setIsUploading(true);
    setError('');
    
    try {
      // 1. Upload files if any
      const uploadedFileIds: string[] = [];
      
      for (const file of uploadedFiles) {
        try {
          setUploadProgress(prev => ({ ...prev, [file.name]: 0 }));
          const result = await apiClient.uploadKnowledgeFile(file);
          uploadedFileIds.push(result.file_id);
          setUploadProgress(prev => ({ ...prev, [file.name]: 100 }));
        } catch (err) {
          console.error(`Failed to upload ${file.name}:`, err);
          setError(`上传文件 ${file.name} 失败: ${err instanceof Error ? err.message : '未知错误'}`);
          setIsUploading(false);
          return;
        }
      }

      // 2. Complete onboarding
      await apiClient.completeOnboarding({
        role: selectedRole,
        agent_type: selectedAgent,
        knowledge_files: uploadedFileIds,
      });

      // 3. Save to localStorage for quick access
      localStorage.setItem('onboarding_completed', 'true');
      localStorage.setItem('user_role', selectedRole);
      localStorage.setItem('selected_agent', selectedAgent);
      
      // 4. Redirect to homepage
      router.push('/');
    } catch (err) {
      console.error('Onboarding failed:', err);
      setError(err instanceof Error ? err.message : '完成引导失败，请重试');
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-teal-50 via-blue-50 to-purple-50 flex flex-col">
      {/* 顶部进度条 */}
      <div className="bg-white border-b border-gray-200 px-6 py-4">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-center justify-between">
            {[1, 2, 3].map((s) => (
              <div key={s} className="flex items-center">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center ${
                    s < step
                      ? 'bg-teal-600 text-white'
                      : s === step
                      ? 'bg-teal-600 text-white'
                      : 'bg-gray-200 text-gray-600'
                  }`}
                >
                  {s < step ? <CheckCircle className="w-5 h-5" /> : s}
                </div>
                {s < 3 && (
                  <div
                    className={`w-24 h-1 ${
                      s < step ? 'bg-teal-600' : 'bg-gray-200'
                    }`}
                  />
                )}
              </div>
            ))}
          </div>
          <div className="flex justify-between mt-2">
            <span className="text-sm font-medium">选择身份</span>
            <span className="text-sm font-medium">上传知识库</span>
            <span className="text-sm font-medium">选择智能体</span>
          </div>
        </div>
      </div>

      {/* 主内容区 */}
      <div className="flex-1 flex items-center justify-center p-6">
        <div className="max-w-4xl w-full">
          {/* 步骤 1: 身份选择 */}
          {step === 1 && (
            <div className="bg-white rounded-2xl p-8 shadow-lg">
              <div className="text-center mb-8">
                <User className="w-16 h-16 text-teal-600 mx-auto mb-4" />
                <h2 className="text-3xl font-bold text-gray-900 mb-2">
                  选择您的身份
                </h2>
                <p className="text-gray-600">
                  让我们了解您的角色，为您提供个性化的体验
                </p>
              </div>

              <div className="grid grid-cols-2 gap-6 mb-8">
                {roles.map((role) => (
                  <button
                    key={role.id}
                    onClick={() => setSelectedRole(role.id)}
                    className={`p-6 rounded-xl border-2 transition-all ${
                      selectedRole === role.id
                        ? 'border-teal-600 bg-teal-50 shadow-md'
                        : 'border-gray-200 hover:border-teal-300'
                    }`}
                  >
                    <div className="text-4xl mb-3">{role.icon}</div>
                    <h3 className="text-xl font-semibold mb-2">{role.name}</h3>
                    <p className="text-gray-600 text-sm">{role.desc}</p>
                  </button>
                ))}
              </div>

              <button
                onClick={() => setStep(2)}
                disabled={!selectedRole}
                className="w-full py-4 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                下一步
                <ChevronRight className="w-5 h-5" />
              </button>
            </div>
          )}

          {/* 步骤 2: 知识库上传 */}
          {step === 2 && (
            <div className="bg-white rounded-2xl p-8 shadow-lg">
              <div className="text-center mb-8">
                <Upload className="w-16 h-16 text-teal-600 mx-auto mb-4" />
                <h2 className="text-3xl font-bold text-gray-900 mb-2">
                  上传您的知识库
                </h2>
                <p className="text-gray-600">
                  上传论文、笔记、数据集等文件，让智能体更懂您（可跳过）
                </p>
              </div>

              <div className="border-2 border-dashed border-gray-300 rounded-xl p-12 text-center mb-6 hover:border-teal-400 transition-colors">
                <input
                  type="file"
                  multiple
                  accept=".pdf,.doc,.docx,.txt,.md,.csv,.xlsx"
                  onChange={handleFileUpload}
                  className="hidden"
                  id="file-upload"
                />
                <label htmlFor="file-upload" className="cursor-pointer">
                  <FileText className="w-12 h-12 text-gray-400 mx-auto mb-4" />
                  <p className="text-lg font-semibold mb-2">点击或拖拽上传文件</p>
                  <p className="text-sm text-gray-500">
                    支持 PDF、Word、Markdown、CSV 等格式
                  </p>
                </label>
              </div>

              {uploadedFiles.length > 0 && (
                <div className="mb-6 space-y-2">
                  <h3 className="font-semibold text-gray-900 mb-3">
                    已选择 {uploadedFiles.length} 个文件:
                  </h3>
                  {uploadedFiles.map((file, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
                    >
                      <div className="flex items-center gap-3">
                        <FileText className="w-5 h-5 text-gray-600" />
                        <span className="text-sm font-medium">{file.name}</span>
                        <span className="text-xs text-gray-500">
                          {(file.size / 1024 / 1024).toFixed(2)} MB
                        </span>
                      </div>
                      <button
                        onClick={() =>
                          setUploadedFiles(uploadedFiles.filter((_, i) => i !== idx))
                        }
                        className="p-1 hover:bg-gray-200 rounded"
                      >
                        <X className="w-4 h-4 text-gray-600" />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex gap-4">
                <button
                  onClick={() => setStep(3)}
                  className="flex-1 py-4 bg-white border-2 border-gray-300 text-gray-700 rounded-xl font-semibold hover:bg-gray-50"
                >
                  跳过
                </button>
                <button
                  onClick={() => setStep(3)}
                  className="flex-1 py-4 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700 flex items-center justify-center gap-2"
                >
                  继续
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          )}

          {/* 步骤 3: 智能体选择 */}
          {step === 3 && (
            <div className="bg-white rounded-2xl p-8 shadow-lg">
              <div className="text-center mb-8">
                <Bot className="w-16 h-16 text-teal-600 mx-auto mb-4" />
                <h2 className="text-3xl font-bold text-gray-900 mb-2">
                  选择您的智能体
                </h2>
                <p className="text-gray-600">
                  选择适合您需求的专业 AI 助手
                </p>
              </div>

              <div className="grid grid-cols-2 gap-6 mb-8">
                {agents.map((agent) => (
                  <button
                    key={agent.id}
                    onClick={() => setSelectedAgent(agent.id)}
                    className={`p-6 rounded-xl border-2 transition-all text-left ${
                      selectedAgent === agent.id
                        ? 'border-teal-600 bg-teal-50 shadow-md'
                        : 'border-gray-200 hover:border-teal-300'
                    }`}
                  >
                    <div className="text-4xl mb-3">{agent.icon}</div>
                    <h3 className="text-xl font-semibold mb-2">{agent.name}</h3>
                    <p className="text-gray-600 text-sm mb-3">{agent.desc}</p>
                    <div className="flex flex-wrap gap-2">
                      {agent.skills.map((skill) => (
                        <span
                          key={skill}
                          className="px-2 py-1 bg-white rounded text-xs text-gray-700 border"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </button>
                ))}
              </div>

              {error && (
                <div className="mb-4 p-4 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">
                  {error}
                </div>
              )}

              <button
                onClick={handleComplete}
                disabled={!selectedAgent || isUploading}
                className="w-full py-4 bg-teal-600 text-white rounded-xl font-semibold hover:bg-teal-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
              >
                {isUploading ? (
                  <>
                    <Loader2 className="w-5 h-5 animate-spin" />
                    正在上传文件...
                  </>
                ) : (
                  <>
                    <Sparkles className="w-5 h-5" />
                    开始对话
                  </>
                )}
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
