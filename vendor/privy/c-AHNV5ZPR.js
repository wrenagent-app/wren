import{d as R,f as U,k as W,m as E,n as H}from"./c-7RMGKR2Q.js";import{a as T}from"./c-LVONV7CB.js";import"./c-UVPP2K7Y.js";import{h as _}from"./c-KVSVVC24.js";import{a as o}from"./c-ZALFOKLC.js";import"./c-2BZ7666M.js";import{d as I}from"./c-5ONRQVWL.js";import{ka as N}from"./c-2VZQB7HJ.js";import"./c-3RWNX7T6.js";import"./c-MZA3D6ZA.js";import"./c-WSIUHEK6.js";import"./c-JGMZWTQG.js";import"./c-ZHAQSROJ.js";import"./c-IKMBIMDU.js";import"./c-3YPGEAEF.js";import{a as S,b as n}from"./c-QNBWCW2I.js";import"./c-RYIAB3Q3.js";import"./c-5VUUCLRC.js";import"./c-ON7H2H7T.js";import"./c-3S4YJRSU.js";import"./c-JSQLT6NS.js";import{j as P}from"./c-ENWVGY26.js";import"./c-6P75ZRUL.js";import"./c-FKNR4ZMH.js";import{Ib as C,Ka as x,Kb as k,Ta as A}from"./c-7TJ4WLVZ.js";import"./c-AE2PCOBC.js";import{a as K,b as Y}from"./c-3POUIAFT.js";import"./c-JDUFIZL3.js";import"./c-HIQPIZUR.js";import"./c-57N6XW4B.js";import"./c-IASXZEP5.js";import"./c-OP4OBD75.js";import"./c-5IEH2OTV.js";import{e as b}from"./c-7SW4JVF5.js";var e=b(Y(),1);var a=b(K(),1);var ne={component:()=>{let[s,m]=(0,a.useState)(!0),{authenticated:p,user:O}=k(),{walletProxy:u,closePrivyModal:y,createAnalyticsEvent:v,client:V}=x(),{navigate:$,data:j,onUserCloseViaDialogOrKeybindRef:F}=C(),[l,z]=(0,a.useState)(void 0),[f,d]=(0,a.useState)(""),[c,w]=(0,a.useState)(!1),{entropyId:h,entropyIdVerifier:M,onCompleteNavigateTo:g,onSuccess:q,onFailure:B}=j.recoverWallet,i=(r="User exited before their wallet could be recovered")=>{y({shouldCallAuthOnSuccess:!1}),B(typeof r=="string"?new P(r):r)};return F.current=i,(0,a.useEffect)((()=>{if(!p)return i("User must be authenticated and have a Privy wallet before it can be recovered")}),[p]),(0,e.jsxs)(o,{children:[(0,e.jsx)(o.Header,{icon:T,title:"Enter your password",subtitle:"Please provision your account on this new device. To continue, enter your recovery password.",showClose:!0,onClose:i}),(0,e.jsx)(o.Body,{children:(0,e.jsx)(G,{children:(0,e.jsxs)("div",{children:[(0,e.jsxs)(U,{children:[(0,e.jsx)(R,{type:s?"password":"text",onChange:r=>(t=>{t&&z(t)})(r.target.value),disabled:c,style:{paddingRight:"2.3rem"}}),(0,e.jsx)(W,{style:{right:"0.75rem"},children:s?(0,e.jsx)(E,{onClick:()=>m(!1)}):(0,e.jsx)(H,{onClick:()=>m(!0)})})]}),!!f&&(0,e.jsx)(J,{children:f})]})})}),(0,e.jsxs)(o.Footer,{children:[(0,e.jsx)(o.HelpText,{children:(0,e.jsxs)(_,{children:[(0,e.jsx)("h4",{children:"Why is this necessary?"}),(0,e.jsx)("p",{children:"You previously set a password for this wallet. This helps ensure only you can access it"})]})}),(0,e.jsx)(o.Actions,{children:(0,e.jsx)(L,{loading:c||!u,disabled:!l,onClick:async()=>{w(!0);let r=await V.getAccessToken(),t=A(O,h);if(!r||!t||l===null)return i("User must be authenticated and have a Privy wallet before it can be recovered");try{v({eventName:"embedded_wallet_recovery_started",payload:{walletAddress:t.address}}),await u?.recover({accessToken:r,entropyId:h,entropyIdVerifier:M,recoveryPassword:l}),d(""),g?$(g):y({shouldCallAuthOnSuccess:!1}),q?.(t),v({eventName:"embedded_wallet_recovery_completed",payload:{walletAddress:t.address}})}catch(D){N(D)?d("Invalid recovery password, please try again."):d("An error has occurred, please try again.")}finally{w(!1)}},$hideAnimations:!h&&c,children:"Recover your account"})}),(0,e.jsx)(o.Watermark,{})]})]})}},G=n.div`
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
`,J=n.div`
  line-height: 20px;
  height: 20px;
  font-size: 13px;
  color: var(--privy-color-error);
  text-align: left;
  margin-top: 0.5rem;
`,L=n(I)`
  ${({$hideAnimations:s})=>s&&S`
      && {
        /* Remove animations because the recoverWallet task on the iframe partially
           blocks the renderer, so the animation stutters and doesn't look good */
        transition: none;
      }
    `}
`;export{ne as PasswordRecoveryScreen,ne as default};
