'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { apiClient } from '@/lib/api';

export default function OnboardingPage() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [preferences, setPreferences] = useState({
    research_field: '',
    experience_level: 'intermediate',
    interests: [] as string[],
  });

  const researchFields = [
    '计算机科学',
    '生物学',
    '化学',
    '物理学',
    '数学',
    '工程学',
    '医学',
    '其他',
  ];

  const interestOptions = [
    '文献检索',
    '数据分析',
    '实验设计',
    '论文写作',
    '代码开发',
    '可视化',
  ];

  const handleComplete = async () => {
    try {
      // 调用 API 更新用户偏好
      await apiClient.completeOnboarding({
        research_field: preferences.research_field,
        interests: preferences.interests,
      });
      toast.success('欢迎来到科研智能体平台！');
      router.push('/dashboard');
    } catch (error) {
      console.error('Failed to complete onboarding:', error);
      toast.error('保存失败，请重试');
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center px-4">
      <div className="max-w-2xl w-full bg-white rounded-2xl shadow-xl p-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">欢迎！让我们了解一下您</h1>
          <p className="text-gray-600">这将帮助我们为您提供更好的体验</p>
          
          {/* 进度条 */}
          <div className="mt-6 flex items-center space-x-2">
            {[1, 2, 3].map((s) => (
              <div
                key={s}
                className={`flex-1 h-2 rounded-full ${
                  s <= step ? 'bg-blue-600' : 'bg-gray-200'
                }`}
              />
            ))}
          </div>
        </div>

        {/* Step 1: 研究领域 */}
        {step === 1 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-gray-900 mb-4">您的研究领域是？</h2>
              <div className="grid grid-cols-2 gap-3">
                {researchFields.map((field) => (
                  <button
                    key={field}
                    onClick={() => setPreferences({ ...preferences, research_field: field })}
                    className={`p-4 border-2 rounded-lg font-medium transition-colors ${
                      preferences.research_field === field
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {field}
                  </button>
                ))}
              </div>
            </div>
            
            <button
              onClick={() => setStep(2)}
              disabled={!preferences.research_field}
              className="w-full bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              下一步
            </button>
          </div>
        )}

        {/* Step 2: 经验水平 */}
        {step === 2 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-gray-900 mb-4">您的经验水平？</h2>
              <div className="space-y-3">
                {[
                  { value: 'beginner', label: '初学者', desc: '刚开始科研工作' },
                  { value: 'intermediate', label: '中级', desc: '有一定科研经验' },
                  { value: 'advanced', label: '高级', desc: '资深研究者' },
                ].map((level) => (
                  <button
                    key={level.value}
                    onClick={() => setPreferences({ ...preferences, experience_level: level.value })}
                    className={`w-full p-4 border-2 rounded-lg text-left transition-colors ${
                      preferences.experience_level === level.value
                        ? 'border-blue-600 bg-blue-50'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    <div className="font-medium text-gray-900">{level.label}</div>
                    <div className="text-sm text-gray-600 mt-1">{level.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => setStep(1)}
                className="flex-1 border border-gray-300 text-gray-700 py-3 rounded-lg font-medium hover:bg-gray-50"
              >
                上一步
              </button>
              <button
                onClick={() => setStep(3)}
                className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700"
              >
                下一步
              </button>
            </div>
          </div>
        )}

        {/* Step 3: 兴趣 */}
        {step === 3 && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-semibold text-gray-900 mb-4">您对哪些功能感兴趣？</h2>
              <div className="grid grid-cols-2 gap-3">
                {interestOptions.map((interest) => (
                  <button
                    key={interest}
                    onClick={() => {
                      const newInterests = preferences.interests.includes(interest)
                        ? preferences.interests.filter((i) => i !== interest)
                        : [...preferences.interests, interest];
                      setPreferences({ ...preferences, interests: newInterests });
                    }}
                    className={`p-4 border-2 rounded-lg font-medium transition-colors ${
                      preferences.interests.includes(interest)
                        ? 'border-blue-600 bg-blue-50 text-blue-700'
                        : 'border-gray-200 hover:border-gray-300'
                    }`}
                  >
                    {interest}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex space-x-3">
              <button
                onClick={() => setStep(2)}
                className="flex-1 border border-gray-300 text-gray-700 py-3 rounded-lg font-medium hover:bg-gray-50"
              >
                上一步
              </button>
              <button
                onClick={handleComplete}
                className="flex-1 bg-blue-600 text-white py-3 rounded-lg font-medium hover:bg-blue-700"
              >
                完成
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
