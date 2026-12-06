import React, { useEffect } from 'react';
import { ArrowRight, ShieldCheck, Truck, User } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function LoginPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const { user } = useAuth();

  useEffect(() => {
    if (user) {
      if (user.isOwner) onNavigate('/admin/dashboard');
      else if (user.role === 'driver') onNavigate('/driver/dashboard');
      else onNavigate('/customer/dashboard');
    }
  }, [user, onNavigate]);

  return (
    <div className="bg-[#F2F5F8] min-h-[calc(100vh-140px)] py-14 px-4">
      <div className="max-w-5xl mx-auto space-y-8">
        <div className="text-center max-w-2xl mx-auto space-y-2">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#D6A83E]">
            GMG TRANSPORT LLC · Role-Based Access
          </p>
          <h1 className="font-display font-bold text-3xl text-[#10243A]">
            Select Your Operations Portal
          </h1>
          <p className="text-sm text-slate-600">
            Customers and Fleet Drivers sign in through dedicated portals with server-enforced
            role access.
          </p>
        </div>

        <div
          className={`grid grid-cols-1 ${
            user?.isOwner ? 'md:grid-cols-3' : 'md:grid-cols-2 max-w-3xl mx-auto'
          } gap-6`}
        >
          {/* Customer Portal Card */}
          <div className="bg-white border border-slate-200 rounded-lg p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-md bg-[#F2F5F8] border border-slate-200 text-[#10243A] flex items-center justify-center">
                <User className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg text-[#10243A]">Customer Portal</h2>
                <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                  Manage container booking requests, track active trips, review quotations, download
                  invoices, and update your company profile.
                </p>
              </div>
            </div>
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/customer/login')}
                className="w-full py-2.5 px-4 bg-[#10243A] text-white text-xs font-semibold rounded-md hover:bg-[#193555] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                Customer Sign In
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/customer/signup')}
                className="w-full py-2 px-4 border border-slate-300 text-[#10243A] text-xs font-semibold rounded-md hover:bg-slate-50 cursor-pointer"
              >
                Create Customer Account
              </button>
            </div>
          </div>

          {/* Driver Portal Card */}
          <div className="bg-[#10243A] text-white border border-slate-800 rounded-lg p-6 flex flex-col justify-between space-y-6">
            <div className="space-y-3">
              <div className="w-11 h-11 rounded-md bg-[#D6A83E] text-[#10243A] flex items-center justify-center">
                <Truck className="w-5 h-5" />
              </div>
              <div>
                <h2 className="font-display font-bold text-lg">Driver Portal</h2>
                <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                  View assigned trips, submit Proof of Delivery photos, and maintain your UAE
                  driving license and vehicle registration details.
                </p>
              </div>
            </div>
            <div className="space-y-2.5 pt-2">
              <button
                type="button"
                onClick={() => onNavigate('/driver/login')}
                className="w-full py-2.5 px-4 bg-[#D6A83E] text-[#10243A] text-xs font-bold rounded-md hover:bg-[#e3b74d] inline-flex items-center justify-center gap-2 cursor-pointer"
              >
                Driver Sign In
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onNavigate('/driver/signup')}
                className="w-full py-2 px-4 border border-slate-600 text-slate-100 text-xs font-semibold rounded-md hover:bg-white/10 cursor-pointer"
              >
                Driver Registration (Requires Approval)
              </button>
            </div>
          </div>

          {/* Admin Portal Card — visible strictly to verified account owner */}
          {user?.isOwner && (
            <div className="bg-[#0B1726] text-white border border-slate-800 rounded-lg p-6 flex flex-col justify-between space-y-6">
              <div className="space-y-3">
                <div className="w-11 h-11 rounded-md bg-white/10 text-[#D6A83E] flex items-center justify-center">
                  <ShieldCheck className="w-5 h-5" />
                </div>
                <div>
                  <h2 className="font-display font-bold text-lg">Admin Portal</h2>
                  <p className="text-xs text-slate-300 mt-1 leading-relaxed">
                    Operations dispatch, customer & driver approvals, fleet scheduling, VAT invoicing,
                    and full user access governance.
                  </p>
                </div>
              </div>
              <div className="space-y-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => onNavigate('/admin/dashboard')}
                  className="w-full py-2.5 px-4 bg-white text-[#10243A] text-xs font-bold rounded-md hover:bg-slate-100 inline-flex items-center justify-center gap-2 cursor-pointer"
                >
                  Open Owner Console
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
                <p className="text-[11px] text-slate-400 text-center pt-1">
                  Account owner access verified
                </p>
              </div>
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-6 pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/gmail')}
            className="text-xs font-semibold text-[#10243A] hover:text-[#D6A83E] underline underline-offset-4 cursor-pointer"
          >
            Open Dispatch Gmail Workspace (Google Sign-In)
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/forms')}
            className="text-xs font-semibold text-[#10243A] hover:text-[#D6A83E] underline underline-offset-4 cursor-pointer"
          >
            Open Google Forms &amp; Firestore Hub
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/docs')}
            className="text-xs font-semibold text-[#10243A] hover:text-[#D6A83E] underline underline-offset-4 cursor-pointer"
          >
            Open Google Docs &amp; Firestore Hub
          </button>
          <button
            type="button"
            onClick={() => onNavigate('/otp-demo')}
            className="text-xs font-semibold text-slate-600 hover:text-[#10243A] underline underline-offset-4 cursor-pointer"
          >
            Preview Glassy Email OTP Verification Flow
          </button>
        </div>
      </div>
    </div>
  );
}
