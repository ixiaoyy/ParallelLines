var QE=Object.defineProperty;var JE=(e,a,i)=>a in e?QE(e,a,{enumerable:!0,configurable:!0,writable:!0,value:i}):e[a]=i;var Re=(e,a,i)=>JE(e,typeof a!="symbol"?a+"":a,i);import{r as Ed,g as Fv,c as $E,R as nc,a as X,j as F,b as eS,T as yn,u as Ot,E as Hv,C as $a,d as Tn,S as tS,e as zv,f as _l,h as ra}from"./index-C8APLiLS.js";import{U as Ln,c as Gv,N as Li,S as Cn,V as qn,C as xt,F as Sd,M as ir,a as et,R as Us,e as _n,w as dn,l as Ef,b as Gl,W as Sf,d as xn,f as Rn,L as Cr,H as Un,D as ei,B as ti,g as Lr,h as oa,p as nS,i as zr,j as xf,k as Vv,m as Oi,O as ar,n as hn,E as Lo,o as Xt,P as va,A as Xv,q as Dl,r as oi,s as er,t as Or,u as Pr,v as ga,x as Ir,y as iS,z as xd,G as bs,I as cn,J as Yi,K as Da,Q as To,T as Wv,X as kv,Y as Ts,Z as jv,_ as Yv,$ as qv,a0 as Zv,a1 as Kv,a2 as Qv,a3 as Jv,a4 as $v,a5 as eg,a6 as tg,a7 as ng,a8 as ig,a9 as ag,aa as rg,ab as sg,ac as og,ad as Vl,ae as wl,af as po,ag as lg,ah as xi,ai as cg,aj as ug,ak as ic,al as fg,am as ac,an as dg,ao as hg,ap as pg,aq as mg,ar as Yt,as as vg,at as gg,au as On,av as wa,aw as Ms,ax as vo,ay as Zn,az as Ur,aA as zn,aB as rc,aC as _g,aD as Td,aE as Md,aF as yd,aG as Mo,aH as bd,aI as Ad,aJ as Rd,aK as Ds,aL as Eg,aM as Sg,aN as Cd,aO as Ud,aP as sc,aQ as xg,aR as Tg,aS as Dd,aT as Nl,aU as Ll,aV as Ol,aW as Pl,aX as Tf,aY as Mf,aZ as yf,a_ as bf,a$ as Af,b0 as Rf,b1 as Cf,b2 as Uf,b3 as Df,b4 as wf,b5 as Nf,b6 as Lf,b7 as Of,b8 as Pf,b9 as If,ba as Bf,bb as Ff,bc as Hf,bd as zf,be as Gf,bf as Vf,bg as Xf,bh as Wf,bi as kf,bj as jf,bk as Yf,bl as qf,bm as Zf,bn as Kf,bo as Qf,bp as Jf,bq as $f,br as Xl,bs as Wl,bt as kl,bu as jl,bv as Yl,bw as yo,bx as ql,by as Mg,bz as ed,bA as yg,bB as go,bC as bg,bD as td,bE as nd,bF as Zi,bG as bo,bH as Zl,bI as wd,bJ as Nd,bK as Ei,bL as Oo,bM as Ag,bN as Rg,bO as Cg,bP as oc,bQ as _m,bR as lc,bS as Ld,bT as Od,bU as Pd,bV as cc,bW as Id,bX as Bd,bY as Fd,bZ as Em,b_ as Hd,b$ as Br,c0 as Fr,c1 as zd,c2 as Ug,c3 as Dg,c4 as aS,c5 as id,c6 as Kl,c7 as wg,c8 as Ng,c9 as rS,ca as Lg,cb as Og,cc as Pg,cd as qi,ce as Ig,cf as Bg,cg as sS,ch as oS,ci as lS,cj as cS,ck as uS,cl as fS,cm as dS,cn as hS,co as pS,cp as mS,cq as vS,cr as gS,cs as _S,ct as ES,cu as SS,cv as xS,cw as TS,cx as MS,cy as Gr,cz as Fg,cA as yS,cB as bS,cC as AS,cD as RS,cE as Gd,cF as CS,cG as US,cH as DS,cI as wS,cJ as NS,cK as LS,cL as OS,cM as PS,cN as Vd,cO as IS,cP as Hg,cQ as BS,cR as FS,cS as HS,cT as zS,cU as GS,cV as VS,cW as XS,cX as WS,cY as zg,cZ as kS,c_ as jS,c$ as YS,d0 as qS,d1 as ZS,d2 as KS,d3 as QS,d4 as JS,d5 as Xd,d6 as Dr,d7 as $S,d8 as ex,d9 as tx,da as nx,db as ix,dc as ax,dd as rx,de as sx,df as ox,dg as lx,dh as cx,di as ux,dj as fx,dk as dx,dl as Wd,dm as _o,dn as hx,dp as px,dq as mx,dr as vx,ds as gx,dt as _x,du as Ex,dv as Sx,dw as xx,dx as Tx,dy as Mx,dz as yx,dA as bx,dB as Gg,dC as Ax,dD as Rx,dE as Cx,dF as Ux,dG as Dx,dH as wx,dI as Nx,dJ as Lx,dK as Ox,dL as Px,dM as Ix,dN as Bx,dO as Fx,dP as Hx,dQ as zx,dR as Gx,dS as Vx,dT as Xx,dU as Wx,dV as kx,dW as jx,dX as Yx,dY as qx,dZ as Zx,d_ as Kx,d$ as Qx,e0 as Jx,e1 as $x,e2 as eT,e3 as tT,e4 as nT,e5 as iT,e6 as aT,e7 as rT,e8 as sT,e9 as oT,ea as lT,eb as cT,ec as ad,ed as uT,ee as Vg,ef as fT,eg as Xg,eh as dT,ei as hT,ej as pT,ek as mT,el as kd,em as vT,en as ln,eo as gT,ep as _T,eq as ET,er as Wg,es as ST,et as xT,eu as TT,ev as MT,ew as yT,ex as bT,ey as AT,ez as RT,eA as CT,eB as UT,eC as DT,eD as wT,eE as NT,eF as kg,eG as LT,eH as OT,eI as PT,eJ as IT,eK as BT,eL as FT,eM as HT,eN as zT,eO as GT,eP as VT,eQ as XT,eR as WT,eS as kT,eT as jT,eU as jg,eV as Yg,eW as YT,eX as qT,eY as ZT,eZ as KT,e_ as QT,e$ as JT,f0 as $T,f1 as uc,f2 as eM,f3 as tM,f4 as nM,f5 as iM,f6 as aM,f7 as As,f8 as rM,f9 as jd,fa as sM,fb as oM,fc as lM,fd as cM,fe as uM,ff as fM,fg as dM,fh as qg,fi as hM,fj as Zg,fk as pM,fl as mM,fm as vM,fn as gM,fo as _M,fp as EM,fq as SM,fr as xM,fs as TM,ft as MM,fu as yM,fv as bM,fw as AM,fx as RM,fy as CM,fz as UM,fA as fc,fB as DM,fC as wM,fD as NM,fE as LM,fF as OM,fG as PM,fH as IM,fI as BM,fJ as FM,fK as Il,fL as Ao,fM as HM,fN as zM,fO as At,fP as GM,fQ as VM,fR as XM,fS as WM,fT as kM,fU as jM,fV as YM,fW as qM,fX as ZM,fY as KM,fZ as QM,f_ as JM,f$ as $M,g0 as ey,g1 as Ro,g2 as ty}from"./wishBranches-DcKE4FnR.js";/**
 * @license
 * Copyright 2010-2025 Three.js Authors
 * SPDX-License-Identifier: MIT
 */function Kg(){let e=null,a=!1,i=null,s=null;function o(c,u){i(c,u),s=e.requestAnimationFrame(o)}return{start:function(){a!==!0&&i!==null&&(s=e.requestAnimationFrame(o),a=!0)},stop:function(){e.cancelAnimationFrame(s),a=!1},setAnimationLoop:function(c){i=c},setContext:function(c){e=c}}}function ny(e){const a=new WeakMap;function i(d,h){const g=d.array,_=d.usage,m=g.byteLength,E=e.createBuffer();e.bindBuffer(h,E),e.bufferData(h,g,_),d.onUploadCallback();let M;if(g instanceof Float32Array)M=e.FLOAT;else if(typeof Float16Array<"u"&&g instanceof Float16Array)M=e.HALF_FLOAT;else if(g instanceof Uint16Array)d.isFloat16BufferAttribute?M=e.HALF_FLOAT:M=e.UNSIGNED_SHORT;else if(g instanceof Int16Array)M=e.SHORT;else if(g instanceof Uint32Array)M=e.UNSIGNED_INT;else if(g instanceof Int32Array)M=e.INT;else if(g instanceof Int8Array)M=e.BYTE;else if(g instanceof Uint8Array)M=e.UNSIGNED_BYTE;else if(g instanceof Uint8ClampedArray)M=e.UNSIGNED_BYTE;else throw new Error("THREE.WebGLAttributes: Unsupported buffer data format: "+g);return{buffer:E,type:M,bytesPerElement:g.BYTES_PER_ELEMENT,version:d.version,size:m}}function s(d,h,g){const _=h.array,m=h.updateRanges;if(e.bindBuffer(g,d),m.length===0)e.bufferSubData(g,0,_);else{m.sort((M,R)=>M.start-R.start);let E=0;for(let M=1;M<m.length;M++){const R=m[E],C=m[M];C.start<=R.start+R.count+1?R.count=Math.max(R.count,C.start+C.count-R.start):(++E,m[E]=C)}m.length=E+1;for(let M=0,R=m.length;M<R;M++){const C=m[M];e.bufferSubData(g,C.start*_.BYTES_PER_ELEMENT,_,C.start,C.count)}h.clearUpdateRanges()}h.onUploadCallback()}function o(d){return d.isInterleavedBufferAttribute&&(d=d.data),a.get(d)}function c(d){d.isInterleavedBufferAttribute&&(d=d.data);const h=a.get(d);h&&(e.deleteBuffer(h.buffer),a.delete(d))}function u(d,h){if(d.isInterleavedBufferAttribute&&(d=d.data),d.isGLBufferAttribute){const _=a.get(d);(!_||_.version<d.version)&&a.set(d,{buffer:d.buffer,type:d.type,bytesPerElement:d.elementSize,version:d.version});return}const g=a.get(d);if(g===void 0)a.set(d,i(d,h));else if(g.version<d.version){if(g.size!==d.array.byteLength)throw new Error("THREE.WebGLAttributes: The size of the buffer attribute's array buffer does not match the original size. Resizing buffer attributes is not supported.");s(g.buffer,d,h),g.version=d.version}}return{get:o,remove:c,update:u}}var iy=`#ifdef USE_ALPHAHASH
	if ( diffuseColor.a < getAlphaHashThreshold( vPosition ) ) discard;
#endif`,ay=`#ifdef USE_ALPHAHASH
	const float ALPHA_HASH_SCALE = 0.05;
	float hash2D( vec2 value ) {
		return fract( 1.0e4 * sin( 17.0 * value.x + 0.1 * value.y ) * ( 0.1 + abs( sin( 13.0 * value.y + value.x ) ) ) );
	}
	float hash3D( vec3 value ) {
		return hash2D( vec2( hash2D( value.xy ), value.z ) );
	}
	float getAlphaHashThreshold( vec3 position ) {
		float maxDeriv = max(
			length( dFdx( position.xyz ) ),
			length( dFdy( position.xyz ) )
		);
		float pixScale = 1.0 / ( ALPHA_HASH_SCALE * maxDeriv );
		vec2 pixScales = vec2(
			exp2( floor( log2( pixScale ) ) ),
			exp2( ceil( log2( pixScale ) ) )
		);
		vec2 alpha = vec2(
			hash3D( floor( pixScales.x * position.xyz ) ),
			hash3D( floor( pixScales.y * position.xyz ) )
		);
		float lerpFactor = fract( log2( pixScale ) );
		float x = ( 1.0 - lerpFactor ) * alpha.x + lerpFactor * alpha.y;
		float a = min( lerpFactor, 1.0 - lerpFactor );
		vec3 cases = vec3(
			x * x / ( 2.0 * a * ( 1.0 - a ) ),
			( x - 0.5 * a ) / ( 1.0 - a ),
			1.0 - ( ( 1.0 - x ) * ( 1.0 - x ) / ( 2.0 * a * ( 1.0 - a ) ) )
		);
		float threshold = ( x < ( 1.0 - a ) )
			? ( ( x < a ) ? cases.x : cases.y )
			: cases.z;
		return clamp( threshold , 1.0e-6, 1.0 );
	}
#endif`,ry=`#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, vAlphaMapUv ).g;
#endif`,sy=`#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,oy=`#ifdef USE_ALPHATEST
	#ifdef ALPHA_TO_COVERAGE
	diffuseColor.a = smoothstep( alphaTest, alphaTest + fwidth( diffuseColor.a ), diffuseColor.a );
	if ( diffuseColor.a == 0.0 ) discard;
	#else
	if ( diffuseColor.a < alphaTest ) discard;
	#endif
#endif`,ly=`#ifdef USE_ALPHATEST
	uniform float alphaTest;
#endif`,cy=`#ifdef USE_AOMAP
	float ambientOcclusion = ( texture2D( aoMap, vAoMapUv ).r - 1.0 ) * aoMapIntensity + 1.0;
	reflectedLight.indirectDiffuse *= ambientOcclusion;
	#if defined( USE_CLEARCOAT ) 
		clearcoatSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_SHEEN ) 
		sheenSpecularIndirect *= ambientOcclusion;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD )
		float dotNV = saturate( dot( geometryNormal, geometryViewDir ) );
		reflectedLight.indirectSpecular *= computeSpecularOcclusion( dotNV, ambientOcclusion, material.roughness );
	#endif
#endif`,uy=`#ifdef USE_AOMAP
	uniform sampler2D aoMap;
	uniform float aoMapIntensity;
#endif`,fy=`#ifdef USE_BATCHING
	#if ! defined( GL_ANGLE_multi_draw )
	#define gl_DrawID _gl_DrawID
	uniform int _gl_DrawID;
	#endif
	uniform highp sampler2D batchingTexture;
	uniform highp usampler2D batchingIdTexture;
	mat4 getBatchingMatrix( const in float i ) {
		int size = textureSize( batchingTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( batchingTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( batchingTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( batchingTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( batchingTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
	float getIndirectIndex( const in int i ) {
		int size = textureSize( batchingIdTexture, 0 ).x;
		int x = i % size;
		int y = i / size;
		return float( texelFetch( batchingIdTexture, ivec2( x, y ), 0 ).r );
	}
#endif
#ifdef USE_BATCHING_COLOR
	uniform sampler2D batchingColorTexture;
	vec3 getBatchingColor( const in float i ) {
		int size = textureSize( batchingColorTexture, 0 ).x;
		int j = int( i );
		int x = j % size;
		int y = j / size;
		return texelFetch( batchingColorTexture, ivec2( x, y ), 0 ).rgb;
	}
#endif`,dy=`#ifdef USE_BATCHING
	mat4 batchingMatrix = getBatchingMatrix( getIndirectIndex( gl_DrawID ) );
#endif`,hy=`vec3 transformed = vec3( position );
#ifdef USE_ALPHAHASH
	vPosition = vec3( position );
#endif`,py=`vec3 objectNormal = vec3( normal );
#ifdef USE_TANGENT
	vec3 objectTangent = vec3( tangent.xyz );
#endif`,my=`float G_BlinnPhong_Implicit( ) {
	return 0.25;
}
float D_BlinnPhong( const in float shininess, const in float dotNH ) {
	return RECIPROCAL_PI * ( shininess * 0.5 + 1.0 ) * pow( dotNH, shininess );
}
vec3 BRDF_BlinnPhong( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in vec3 specularColor, const in float shininess ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( specularColor, 1.0, dotVH );
	float G = G_BlinnPhong_Implicit( );
	float D = D_BlinnPhong( shininess, dotNH );
	return F * ( G * D );
} // validated`,vy=`#ifdef USE_IRIDESCENCE
	const mat3 XYZ_TO_REC709 = mat3(
		 3.2404542, -0.9692660,  0.0556434,
		-1.5371385,  1.8760108, -0.2040259,
		-0.4985314,  0.0415560,  1.0572252
	);
	vec3 Fresnel0ToIor( vec3 fresnel0 ) {
		vec3 sqrtF0 = sqrt( fresnel0 );
		return ( vec3( 1.0 ) + sqrtF0 ) / ( vec3( 1.0 ) - sqrtF0 );
	}
	vec3 IorToFresnel0( vec3 transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - vec3( incidentIor ) ) / ( transmittedIor + vec3( incidentIor ) ) );
	}
	float IorToFresnel0( float transmittedIor, float incidentIor ) {
		return pow2( ( transmittedIor - incidentIor ) / ( transmittedIor + incidentIor ));
	}
	vec3 evalSensitivity( float OPD, vec3 shift ) {
		float phase = 2.0 * PI * OPD * 1.0e-9;
		vec3 val = vec3( 5.4856e-13, 4.4201e-13, 5.2481e-13 );
		vec3 pos = vec3( 1.6810e+06, 1.7953e+06, 2.2084e+06 );
		vec3 var = vec3( 4.3278e+09, 9.3046e+09, 6.6121e+09 );
		vec3 xyz = val * sqrt( 2.0 * PI * var ) * cos( pos * phase + shift ) * exp( - pow2( phase ) * var );
		xyz.x += 9.7470e-14 * sqrt( 2.0 * PI * 4.5282e+09 ) * cos( 2.2399e+06 * phase + shift[ 0 ] ) * exp( - 4.5282e+09 * pow2( phase ) );
		xyz /= 1.0685e-7;
		vec3 rgb = XYZ_TO_REC709 * xyz;
		return rgb;
	}
	vec3 evalIridescence( float outsideIOR, float eta2, float cosTheta1, float thinFilmThickness, vec3 baseF0 ) {
		vec3 I;
		float iridescenceIOR = mix( outsideIOR, eta2, smoothstep( 0.0, 0.03, thinFilmThickness ) );
		float sinTheta2Sq = pow2( outsideIOR / iridescenceIOR ) * ( 1.0 - pow2( cosTheta1 ) );
		float cosTheta2Sq = 1.0 - sinTheta2Sq;
		if ( cosTheta2Sq < 0.0 ) {
			return vec3( 1.0 );
		}
		float cosTheta2 = sqrt( cosTheta2Sq );
		float R0 = IorToFresnel0( iridescenceIOR, outsideIOR );
		float R12 = F_Schlick( R0, 1.0, cosTheta1 );
		float T121 = 1.0 - R12;
		float phi12 = 0.0;
		if ( iridescenceIOR < outsideIOR ) phi12 = PI;
		float phi21 = PI - phi12;
		vec3 baseIOR = Fresnel0ToIor( clamp( baseF0, 0.0, 0.9999 ) );		vec3 R1 = IorToFresnel0( baseIOR, iridescenceIOR );
		vec3 R23 = F_Schlick( R1, 1.0, cosTheta2 );
		vec3 phi23 = vec3( 0.0 );
		if ( baseIOR[ 0 ] < iridescenceIOR ) phi23[ 0 ] = PI;
		if ( baseIOR[ 1 ] < iridescenceIOR ) phi23[ 1 ] = PI;
		if ( baseIOR[ 2 ] < iridescenceIOR ) phi23[ 2 ] = PI;
		float OPD = 2.0 * iridescenceIOR * thinFilmThickness * cosTheta2;
		vec3 phi = vec3( phi21 ) + phi23;
		vec3 R123 = clamp( R12 * R23, 1e-5, 0.9999 );
		vec3 r123 = sqrt( R123 );
		vec3 Rs = pow2( T121 ) * R23 / ( vec3( 1.0 ) - R123 );
		vec3 C0 = R12 + Rs;
		I = C0;
		vec3 Cm = Rs - T121;
		for ( int m = 1; m <= 2; ++ m ) {
			Cm *= r123;
			vec3 Sm = 2.0 * evalSensitivity( float( m ) * OPD, float( m ) * phi );
			I += Cm * Sm;
		}
		return max( I, vec3( 0.0 ) );
	}
#endif`,gy=`#ifdef USE_BUMPMAP
	uniform sampler2D bumpMap;
	uniform float bumpScale;
	vec2 dHdxy_fwd() {
		vec2 dSTdx = dFdx( vBumpMapUv );
		vec2 dSTdy = dFdy( vBumpMapUv );
		float Hll = bumpScale * texture2D( bumpMap, vBumpMapUv ).x;
		float dBx = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdx ).x - Hll;
		float dBy = bumpScale * texture2D( bumpMap, vBumpMapUv + dSTdy ).x - Hll;
		return vec2( dBx, dBy );
	}
	vec3 perturbNormalArb( vec3 surf_pos, vec3 surf_norm, vec2 dHdxy, float faceDirection ) {
		vec3 vSigmaX = normalize( dFdx( surf_pos.xyz ) );
		vec3 vSigmaY = normalize( dFdy( surf_pos.xyz ) );
		vec3 vN = surf_norm;
		vec3 R1 = cross( vSigmaY, vN );
		vec3 R2 = cross( vN, vSigmaX );
		float fDet = dot( vSigmaX, R1 ) * faceDirection;
		vec3 vGrad = sign( fDet ) * ( dHdxy.x * R1 + dHdxy.y * R2 );
		return normalize( abs( fDet ) * surf_norm - vGrad );
	}
#endif`,_y=`#if NUM_CLIPPING_PLANES > 0
	vec4 plane;
	#ifdef ALPHA_TO_COVERAGE
		float distanceToPlane, distanceGradient;
		float clipOpacity = 1.0;
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
			distanceGradient = fwidth( distanceToPlane ) / 2.0;
			clipOpacity *= smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			if ( clipOpacity == 0.0 ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			float unionClipOpacity = 1.0;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				distanceToPlane = - dot( vClipPosition, plane.xyz ) + plane.w;
				distanceGradient = fwidth( distanceToPlane ) / 2.0;
				unionClipOpacity *= 1.0 - smoothstep( - distanceGradient, distanceGradient, distanceToPlane );
			}
			#pragma unroll_loop_end
			clipOpacity *= 1.0 - unionClipOpacity;
		#endif
		diffuseColor.a *= clipOpacity;
		if ( diffuseColor.a == 0.0 ) discard;
	#else
		#pragma unroll_loop_start
		for ( int i = 0; i < UNION_CLIPPING_PLANES; i ++ ) {
			plane = clippingPlanes[ i ];
			if ( dot( vClipPosition, plane.xyz ) > plane.w ) discard;
		}
		#pragma unroll_loop_end
		#if UNION_CLIPPING_PLANES < NUM_CLIPPING_PLANES
			bool clipped = true;
			#pragma unroll_loop_start
			for ( int i = UNION_CLIPPING_PLANES; i < NUM_CLIPPING_PLANES; i ++ ) {
				plane = clippingPlanes[ i ];
				clipped = ( dot( vClipPosition, plane.xyz ) > plane.w ) && clipped;
			}
			#pragma unroll_loop_end
			if ( clipped ) discard;
		#endif
	#endif
#endif`,Ey=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
	uniform vec4 clippingPlanes[ NUM_CLIPPING_PLANES ];
#endif`,Sy=`#if NUM_CLIPPING_PLANES > 0
	varying vec3 vClipPosition;
#endif`,xy=`#if NUM_CLIPPING_PLANES > 0
	vClipPosition = - mvPosition.xyz;
#endif`,Ty=`#if defined( USE_COLOR_ALPHA )
	diffuseColor *= vColor;
#elif defined( USE_COLOR )
	diffuseColor.rgb *= vColor;
#endif`,My=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR )
	varying vec3 vColor;
#endif`,yy=`#if defined( USE_COLOR_ALPHA )
	varying vec4 vColor;
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	varying vec3 vColor;
#endif`,by=`#if defined( USE_COLOR_ALPHA )
	vColor = vec4( 1.0 );
#elif defined( USE_COLOR ) || defined( USE_INSTANCING_COLOR ) || defined( USE_BATCHING_COLOR )
	vColor = vec3( 1.0 );
#endif
#ifdef USE_COLOR
	vColor *= color;
#endif
#ifdef USE_INSTANCING_COLOR
	vColor.xyz *= instanceColor.xyz;
#endif
#ifdef USE_BATCHING_COLOR
	vec3 batchingColor = getBatchingColor( getIndirectIndex( gl_DrawID ) );
	vColor.xyz *= batchingColor.xyz;
#endif`,Ay=`#define PI 3.141592653589793
#define PI2 6.283185307179586
#define PI_HALF 1.5707963267948966
#define RECIPROCAL_PI 0.3183098861837907
#define RECIPROCAL_PI2 0.15915494309189535
#define EPSILON 1e-6
#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
#define whiteComplement( a ) ( 1.0 - saturate( a ) )
float pow2( const in float x ) { return x*x; }
vec3 pow2( const in vec3 x ) { return x*x; }
float pow3( const in float x ) { return x*x*x; }
float pow4( const in float x ) { float x2 = x*x; return x2*x2; }
float max3( const in vec3 v ) { return max( max( v.x, v.y ), v.z ); }
float average( const in vec3 v ) { return dot( v, vec3( 0.3333333 ) ); }
highp float rand( const in vec2 uv ) {
	const highp float a = 12.9898, b = 78.233, c = 43758.5453;
	highp float dt = dot( uv.xy, vec2( a,b ) ), sn = mod( dt, PI );
	return fract( sin( sn ) * c );
}
#ifdef HIGH_PRECISION
	float precisionSafeLength( vec3 v ) { return length( v ); }
#else
	float precisionSafeLength( vec3 v ) {
		float maxComponent = max3( abs( v ) );
		return length( v / maxComponent ) * maxComponent;
	}
#endif
struct IncidentLight {
	vec3 color;
	vec3 direction;
	bool visible;
};
struct ReflectedLight {
	vec3 directDiffuse;
	vec3 directSpecular;
	vec3 indirectDiffuse;
	vec3 indirectSpecular;
};
#ifdef USE_ALPHAHASH
	varying vec3 vPosition;
#endif
vec3 transformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( matrix * vec4( dir, 0.0 ) ).xyz );
}
vec3 inverseTransformDirection( in vec3 dir, in mat4 matrix ) {
	return normalize( ( vec4( dir, 0.0 ) * matrix ).xyz );
}
bool isPerspectiveMatrix( mat4 m ) {
	return m[ 2 ][ 3 ] == - 1.0;
}
vec2 equirectUv( in vec3 dir ) {
	float u = atan( dir.z, dir.x ) * RECIPROCAL_PI2 + 0.5;
	float v = asin( clamp( dir.y, - 1.0, 1.0 ) ) * RECIPROCAL_PI + 0.5;
	return vec2( u, v );
}
vec3 BRDF_Lambert( const in vec3 diffuseColor ) {
	return RECIPROCAL_PI * diffuseColor;
}
vec3 F_Schlick( const in vec3 f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
}
float F_Schlick( const in float f0, const in float f90, const in float dotVH ) {
	float fresnel = exp2( ( - 5.55473 * dotVH - 6.98316 ) * dotVH );
	return f0 * ( 1.0 - fresnel ) + ( f90 * fresnel );
} // validated`,Ry=`#ifdef ENVMAP_TYPE_CUBE_UV
	#define cubeUV_minMipLevel 4.0
	#define cubeUV_minTileSize 16.0
	float getFace( vec3 direction ) {
		vec3 absDirection = abs( direction );
		float face = - 1.0;
		if ( absDirection.x > absDirection.z ) {
			if ( absDirection.x > absDirection.y )
				face = direction.x > 0.0 ? 0.0 : 3.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		} else {
			if ( absDirection.z > absDirection.y )
				face = direction.z > 0.0 ? 2.0 : 5.0;
			else
				face = direction.y > 0.0 ? 1.0 : 4.0;
		}
		return face;
	}
	vec2 getUV( vec3 direction, float face ) {
		vec2 uv;
		if ( face == 0.0 ) {
			uv = vec2( direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 1.0 ) {
			uv = vec2( - direction.x, - direction.z ) / abs( direction.y );
		} else if ( face == 2.0 ) {
			uv = vec2( - direction.x, direction.y ) / abs( direction.z );
		} else if ( face == 3.0 ) {
			uv = vec2( - direction.z, direction.y ) / abs( direction.x );
		} else if ( face == 4.0 ) {
			uv = vec2( - direction.x, direction.z ) / abs( direction.y );
		} else {
			uv = vec2( direction.x, direction.y ) / abs( direction.z );
		}
		return 0.5 * ( uv + 1.0 );
	}
	vec3 bilinearCubeUV( sampler2D envMap, vec3 direction, float mipInt ) {
		float face = getFace( direction );
		float filterInt = max( cubeUV_minMipLevel - mipInt, 0.0 );
		mipInt = max( mipInt, cubeUV_minMipLevel );
		float faceSize = exp2( mipInt );
		highp vec2 uv = getUV( direction, face ) * ( faceSize - 2.0 ) + 1.0;
		if ( face > 2.0 ) {
			uv.y += faceSize;
			face -= 3.0;
		}
		uv.x += face * faceSize;
		uv.x += filterInt * 3.0 * cubeUV_minTileSize;
		uv.y += 4.0 * ( exp2( CUBEUV_MAX_MIP ) - faceSize );
		uv.x *= CUBEUV_TEXEL_WIDTH;
		uv.y *= CUBEUV_TEXEL_HEIGHT;
		#ifdef texture2DGradEXT
			return texture2DGradEXT( envMap, uv, vec2( 0.0 ), vec2( 0.0 ) ).rgb;
		#else
			return texture2D( envMap, uv ).rgb;
		#endif
	}
	#define cubeUV_r0 1.0
	#define cubeUV_m0 - 2.0
	#define cubeUV_r1 0.8
	#define cubeUV_m1 - 1.0
	#define cubeUV_r4 0.4
	#define cubeUV_m4 2.0
	#define cubeUV_r5 0.305
	#define cubeUV_m5 3.0
	#define cubeUV_r6 0.21
	#define cubeUV_m6 4.0
	float roughnessToMip( float roughness ) {
		float mip = 0.0;
		if ( roughness >= cubeUV_r1 ) {
			mip = ( cubeUV_r0 - roughness ) * ( cubeUV_m1 - cubeUV_m0 ) / ( cubeUV_r0 - cubeUV_r1 ) + cubeUV_m0;
		} else if ( roughness >= cubeUV_r4 ) {
			mip = ( cubeUV_r1 - roughness ) * ( cubeUV_m4 - cubeUV_m1 ) / ( cubeUV_r1 - cubeUV_r4 ) + cubeUV_m1;
		} else if ( roughness >= cubeUV_r5 ) {
			mip = ( cubeUV_r4 - roughness ) * ( cubeUV_m5 - cubeUV_m4 ) / ( cubeUV_r4 - cubeUV_r5 ) + cubeUV_m4;
		} else if ( roughness >= cubeUV_r6 ) {
			mip = ( cubeUV_r5 - roughness ) * ( cubeUV_m6 - cubeUV_m5 ) / ( cubeUV_r5 - cubeUV_r6 ) + cubeUV_m5;
		} else {
			mip = - 2.0 * log2( 1.16 * roughness );		}
		return mip;
	}
	vec4 textureCubeUV( sampler2D envMap, vec3 sampleDir, float roughness ) {
		float mip = clamp( roughnessToMip( roughness ), cubeUV_m0, CUBEUV_MAX_MIP );
		float mipF = fract( mip );
		float mipInt = floor( mip );
		vec3 color0 = bilinearCubeUV( envMap, sampleDir, mipInt );
		if ( mipF == 0.0 ) {
			return vec4( color0, 1.0 );
		} else {
			vec3 color1 = bilinearCubeUV( envMap, sampleDir, mipInt + 1.0 );
			return vec4( mix( color0, color1, mipF ), 1.0 );
		}
	}
#endif`,Cy=`vec3 transformedNormal = objectNormal;
#ifdef USE_TANGENT
	vec3 transformedTangent = objectTangent;
#endif
#ifdef USE_BATCHING
	mat3 bm = mat3( batchingMatrix );
	transformedNormal /= vec3( dot( bm[ 0 ], bm[ 0 ] ), dot( bm[ 1 ], bm[ 1 ] ), dot( bm[ 2 ], bm[ 2 ] ) );
	transformedNormal = bm * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = bm * transformedTangent;
	#endif
#endif
#ifdef USE_INSTANCING
	mat3 im = mat3( instanceMatrix );
	transformedNormal /= vec3( dot( im[ 0 ], im[ 0 ] ), dot( im[ 1 ], im[ 1 ] ), dot( im[ 2 ], im[ 2 ] ) );
	transformedNormal = im * transformedNormal;
	#ifdef USE_TANGENT
		transformedTangent = im * transformedTangent;
	#endif
#endif
transformedNormal = normalMatrix * transformedNormal;
#ifdef FLIP_SIDED
	transformedNormal = - transformedNormal;
#endif
#ifdef USE_TANGENT
	transformedTangent = ( modelViewMatrix * vec4( transformedTangent, 0.0 ) ).xyz;
	#ifdef FLIP_SIDED
		transformedTangent = - transformedTangent;
	#endif
#endif`,Uy=`#ifdef USE_DISPLACEMENTMAP
	uniform sampler2D displacementMap;
	uniform float displacementScale;
	uniform float displacementBias;
#endif`,Dy=`#ifdef USE_DISPLACEMENTMAP
	transformed += normalize( objectNormal ) * ( texture2D( displacementMap, vDisplacementMapUv ).x * displacementScale + displacementBias );
#endif`,wy=`#ifdef USE_EMISSIVEMAP
	vec4 emissiveColor = texture2D( emissiveMap, vEmissiveMapUv );
	#ifdef DECODE_VIDEO_TEXTURE_EMISSIVE
		emissiveColor = sRGBTransferEOTF( emissiveColor );
	#endif
	totalEmissiveRadiance *= emissiveColor.rgb;
#endif`,Ny=`#ifdef USE_EMISSIVEMAP
	uniform sampler2D emissiveMap;
#endif`,Ly="gl_FragColor = linearToOutputTexel( gl_FragColor );",Oy=`vec4 LinearTransferOETF( in vec4 value ) {
	return value;
}
vec4 sRGBTransferEOTF( in vec4 value ) {
	return vec4( mix( pow( value.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), value.rgb * 0.0773993808, vec3( lessThanEqual( value.rgb, vec3( 0.04045 ) ) ) ), value.a );
}
vec4 sRGBTransferOETF( in vec4 value ) {
	return vec4( mix( pow( value.rgb, vec3( 0.41666 ) ) * 1.055 - vec3( 0.055 ), value.rgb * 12.92, vec3( lessThanEqual( value.rgb, vec3( 0.0031308 ) ) ) ), value.a );
}`,Py=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vec3 cameraToFrag;
		if ( isOrthographic ) {
			cameraToFrag = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToFrag = normalize( vWorldPosition - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vec3 reflectVec = reflect( cameraToFrag, worldNormal );
		#else
			vec3 reflectVec = refract( cameraToFrag, worldNormal, refractionRatio );
		#endif
	#else
		vec3 reflectVec = vReflect;
	#endif
	#ifdef ENVMAP_TYPE_CUBE
		vec4 envColor = textureCube( envMap, envMapRotation * vec3( flipEnvMap * reflectVec.x, reflectVec.yz ) );
	#else
		vec4 envColor = vec4( 0.0 );
	#endif
	#ifdef ENVMAP_BLENDING_MULTIPLY
		outgoingLight = mix( outgoingLight, outgoingLight * envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_MIX )
		outgoingLight = mix( outgoingLight, envColor.xyz, specularStrength * reflectivity );
	#elif defined( ENVMAP_BLENDING_ADD )
		outgoingLight += envColor.xyz * specularStrength * reflectivity;
	#endif
#endif`,Iy=`#ifdef USE_ENVMAP
	uniform float envMapIntensity;
	uniform float flipEnvMap;
	uniform mat3 envMapRotation;
	#ifdef ENVMAP_TYPE_CUBE
		uniform samplerCube envMap;
	#else
		uniform sampler2D envMap;
	#endif
#endif`,By=`#ifdef USE_ENVMAP
	uniform float reflectivity;
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		varying vec3 vWorldPosition;
		uniform float refractionRatio;
	#else
		varying vec3 vReflect;
	#endif
#endif`,Fy=`#ifdef USE_ENVMAP
	#if defined( USE_BUMPMAP ) || defined( USE_NORMALMAP ) || defined( PHONG ) || defined( LAMBERT )
		#define ENV_WORLDPOS
	#endif
	#ifdef ENV_WORLDPOS
		
		varying vec3 vWorldPosition;
	#else
		varying vec3 vReflect;
		uniform float refractionRatio;
	#endif
#endif`,Hy=`#ifdef USE_ENVMAP
	#ifdef ENV_WORLDPOS
		vWorldPosition = worldPosition.xyz;
	#else
		vec3 cameraToVertex;
		if ( isOrthographic ) {
			cameraToVertex = normalize( vec3( - viewMatrix[ 0 ][ 2 ], - viewMatrix[ 1 ][ 2 ], - viewMatrix[ 2 ][ 2 ] ) );
		} else {
			cameraToVertex = normalize( worldPosition.xyz - cameraPosition );
		}
		vec3 worldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
		#ifdef ENVMAP_MODE_REFLECTION
			vReflect = reflect( cameraToVertex, worldNormal );
		#else
			vReflect = refract( cameraToVertex, worldNormal, refractionRatio );
		#endif
	#endif
#endif`,zy=`#ifdef USE_FOG
	vFogDepth = - mvPosition.z;
#endif`,Gy=`#ifdef USE_FOG
	varying float vFogDepth;
#endif`,Vy=`#ifdef USE_FOG
	#ifdef FOG_EXP2
		float fogFactor = 1.0 - exp( - fogDensity * fogDensity * vFogDepth * vFogDepth );
	#else
		float fogFactor = smoothstep( fogNear, fogFar, vFogDepth );
	#endif
	gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`,Xy=`#ifdef USE_FOG
	uniform vec3 fogColor;
	varying float vFogDepth;
	#ifdef FOG_EXP2
		uniform float fogDensity;
	#else
		uniform float fogNear;
		uniform float fogFar;
	#endif
#endif`,Wy=`#ifdef USE_GRADIENTMAP
	uniform sampler2D gradientMap;
#endif
vec3 getGradientIrradiance( vec3 normal, vec3 lightDirection ) {
	float dotNL = dot( normal, lightDirection );
	vec2 coord = vec2( dotNL * 0.5 + 0.5, 0.0 );
	#ifdef USE_GRADIENTMAP
		return vec3( texture2D( gradientMap, coord ).r );
	#else
		vec2 fw = fwidth( coord ) * 0.5;
		return mix( vec3( 0.7 ), vec3( 1.0 ), smoothstep( 0.7 - fw.x, 0.7 + fw.x, coord.x ) );
	#endif
}`,ky=`#ifdef USE_LIGHTMAP
	uniform sampler2D lightMap;
	uniform float lightMapIntensity;
#endif`,jy=`LambertMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularStrength = specularStrength;`,Yy=`varying vec3 vViewPosition;
struct LambertMaterial {
	vec3 diffuseColor;
	float specularStrength;
};
void RE_Direct_Lambert( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Lambert( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in LambertMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Lambert
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Lambert`,qy=`uniform bool receiveShadow;
uniform vec3 ambientLightColor;
#if defined( USE_LIGHT_PROBES )
	uniform vec3 lightProbe[ 9 ];
#endif
vec3 shGetIrradianceAt( in vec3 normal, in vec3 shCoefficients[ 9 ] ) {
	float x = normal.x, y = normal.y, z = normal.z;
	vec3 result = shCoefficients[ 0 ] * 0.886227;
	result += shCoefficients[ 1 ] * 2.0 * 0.511664 * y;
	result += shCoefficients[ 2 ] * 2.0 * 0.511664 * z;
	result += shCoefficients[ 3 ] * 2.0 * 0.511664 * x;
	result += shCoefficients[ 4 ] * 2.0 * 0.429043 * x * y;
	result += shCoefficients[ 5 ] * 2.0 * 0.429043 * y * z;
	result += shCoefficients[ 6 ] * ( 0.743125 * z * z - 0.247708 );
	result += shCoefficients[ 7 ] * 2.0 * 0.429043 * x * z;
	result += shCoefficients[ 8 ] * 0.429043 * ( x * x - y * y );
	return result;
}
vec3 getLightProbeIrradiance( const in vec3 lightProbe[ 9 ], const in vec3 normal ) {
	vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
	vec3 irradiance = shGetIrradianceAt( worldNormal, lightProbe );
	return irradiance;
}
vec3 getAmbientLightIrradiance( const in vec3 ambientLightColor ) {
	vec3 irradiance = ambientLightColor;
	return irradiance;
}
float getDistanceAttenuation( const in float lightDistance, const in float cutoffDistance, const in float decayExponent ) {
	float distanceFalloff = 1.0 / max( pow( lightDistance, decayExponent ), 0.01 );
	if ( cutoffDistance > 0.0 ) {
		distanceFalloff *= pow2( saturate( 1.0 - pow4( lightDistance / cutoffDistance ) ) );
	}
	return distanceFalloff;
}
float getSpotAttenuation( const in float coneCosine, const in float penumbraCosine, const in float angleCosine ) {
	return smoothstep( coneCosine, penumbraCosine, angleCosine );
}
#if NUM_DIR_LIGHTS > 0
	struct DirectionalLight {
		vec3 direction;
		vec3 color;
	};
	uniform DirectionalLight directionalLights[ NUM_DIR_LIGHTS ];
	void getDirectionalLightInfo( const in DirectionalLight directionalLight, out IncidentLight light ) {
		light.color = directionalLight.color;
		light.direction = directionalLight.direction;
		light.visible = true;
	}
#endif
#if NUM_POINT_LIGHTS > 0
	struct PointLight {
		vec3 position;
		vec3 color;
		float distance;
		float decay;
	};
	uniform PointLight pointLights[ NUM_POINT_LIGHTS ];
	void getPointLightInfo( const in PointLight pointLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = pointLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float lightDistance = length( lVector );
		light.color = pointLight.color;
		light.color *= getDistanceAttenuation( lightDistance, pointLight.distance, pointLight.decay );
		light.visible = ( light.color != vec3( 0.0 ) );
	}
#endif
#if NUM_SPOT_LIGHTS > 0
	struct SpotLight {
		vec3 position;
		vec3 direction;
		vec3 color;
		float distance;
		float decay;
		float coneCos;
		float penumbraCos;
	};
	uniform SpotLight spotLights[ NUM_SPOT_LIGHTS ];
	void getSpotLightInfo( const in SpotLight spotLight, const in vec3 geometryPosition, out IncidentLight light ) {
		vec3 lVector = spotLight.position - geometryPosition;
		light.direction = normalize( lVector );
		float angleCos = dot( light.direction, spotLight.direction );
		float spotAttenuation = getSpotAttenuation( spotLight.coneCos, spotLight.penumbraCos, angleCos );
		if ( spotAttenuation > 0.0 ) {
			float lightDistance = length( lVector );
			light.color = spotLight.color * spotAttenuation;
			light.color *= getDistanceAttenuation( lightDistance, spotLight.distance, spotLight.decay );
			light.visible = ( light.color != vec3( 0.0 ) );
		} else {
			light.color = vec3( 0.0 );
			light.visible = false;
		}
	}
#endif
#if NUM_RECT_AREA_LIGHTS > 0
	struct RectAreaLight {
		vec3 color;
		vec3 position;
		vec3 halfWidth;
		vec3 halfHeight;
	};
	uniform sampler2D ltc_1;	uniform sampler2D ltc_2;
	uniform RectAreaLight rectAreaLights[ NUM_RECT_AREA_LIGHTS ];
#endif
#if NUM_HEMI_LIGHTS > 0
	struct HemisphereLight {
		vec3 direction;
		vec3 skyColor;
		vec3 groundColor;
	};
	uniform HemisphereLight hemisphereLights[ NUM_HEMI_LIGHTS ];
	vec3 getHemisphereLightIrradiance( const in HemisphereLight hemiLight, const in vec3 normal ) {
		float dotNL = dot( normal, hemiLight.direction );
		float hemiDiffuseWeight = 0.5 * dotNL + 0.5;
		vec3 irradiance = mix( hemiLight.groundColor, hemiLight.skyColor, hemiDiffuseWeight );
		return irradiance;
	}
#endif`,Zy=`#ifdef USE_ENVMAP
	vec3 getIBLIrradiance( const in vec3 normal ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 worldNormal = inverseTransformDirection( normal, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * worldNormal, 1.0 );
			return PI * envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	vec3 getIBLRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness ) {
		#ifdef ENVMAP_TYPE_CUBE_UV
			vec3 reflectVec = reflect( - viewDir, normal );
			reflectVec = normalize( mix( reflectVec, normal, pow4( roughness ) ) );
			reflectVec = inverseTransformDirection( reflectVec, viewMatrix );
			vec4 envMapColor = textureCubeUV( envMap, envMapRotation * reflectVec, roughness );
			return envMapColor.rgb * envMapIntensity;
		#else
			return vec3( 0.0 );
		#endif
	}
	#ifdef USE_ANISOTROPY
		vec3 getIBLAnisotropyRadiance( const in vec3 viewDir, const in vec3 normal, const in float roughness, const in vec3 bitangent, const in float anisotropy ) {
			#ifdef ENVMAP_TYPE_CUBE_UV
				vec3 bentNormal = cross( bitangent, viewDir );
				bentNormal = normalize( cross( bentNormal, bitangent ) );
				bentNormal = normalize( mix( bentNormal, normal, pow2( pow2( 1.0 - anisotropy * ( 1.0 - roughness ) ) ) ) );
				return getIBLRadiance( viewDir, bentNormal, roughness );
			#else
				return vec3( 0.0 );
			#endif
		}
	#endif
#endif`,Ky=`ToonMaterial material;
material.diffuseColor = diffuseColor.rgb;`,Qy=`varying vec3 vViewPosition;
struct ToonMaterial {
	vec3 diffuseColor;
};
void RE_Direct_Toon( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 irradiance = getGradientIrradiance( geometryNormal, directLight.direction ) * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
void RE_IndirectDiffuse_Toon( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in ToonMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_Toon
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Toon`,Jy=`BlinnPhongMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.specularColor = specular;
material.specularShininess = shininess;
material.specularStrength = specularStrength;`,$y=`varying vec3 vViewPosition;
struct BlinnPhongMaterial {
	vec3 diffuseColor;
	vec3 specularColor;
	float specularShininess;
	float specularStrength;
};
void RE_Direct_BlinnPhong( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
	reflectedLight.directSpecular += irradiance * BRDF_BlinnPhong( directLight.direction, geometryViewDir, geometryNormal, material.specularColor, material.specularShininess ) * material.specularStrength;
}
void RE_IndirectDiffuse_BlinnPhong( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in BlinnPhongMaterial material, inout ReflectedLight reflectedLight ) {
	reflectedLight.indirectDiffuse += irradiance * BRDF_Lambert( material.diffuseColor );
}
#define RE_Direct				RE_Direct_BlinnPhong
#define RE_IndirectDiffuse		RE_IndirectDiffuse_BlinnPhong`,e1=`PhysicalMaterial material;
material.diffuseColor = diffuseColor.rgb;
material.diffuseContribution = diffuseColor.rgb * ( 1.0 - metalnessFactor );
material.metalness = metalnessFactor;
vec3 dxy = max( abs( dFdx( nonPerturbedNormal ) ), abs( dFdy( nonPerturbedNormal ) ) );
float geometryRoughness = max( max( dxy.x, dxy.y ), dxy.z );
material.roughness = max( roughnessFactor, 0.0525 );material.roughness += geometryRoughness;
material.roughness = min( material.roughness, 1.0 );
#ifdef IOR
	material.ior = ior;
	#ifdef USE_SPECULAR
		float specularIntensityFactor = specularIntensity;
		vec3 specularColorFactor = specularColor;
		#ifdef USE_SPECULAR_COLORMAP
			specularColorFactor *= texture2D( specularColorMap, vSpecularColorMapUv ).rgb;
		#endif
		#ifdef USE_SPECULAR_INTENSITYMAP
			specularIntensityFactor *= texture2D( specularIntensityMap, vSpecularIntensityMapUv ).a;
		#endif
		material.specularF90 = mix( specularIntensityFactor, 1.0, metalnessFactor );
	#else
		float specularIntensityFactor = 1.0;
		vec3 specularColorFactor = vec3( 1.0 );
		material.specularF90 = 1.0;
	#endif
	material.specularColor = min( pow2( ( material.ior - 1.0 ) / ( material.ior + 1.0 ) ) * specularColorFactor, vec3( 1.0 ) ) * specularIntensityFactor;
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
#else
	material.specularColor = vec3( 0.04 );
	material.specularColorBlended = mix( material.specularColor, diffuseColor.rgb, metalnessFactor );
	material.specularF90 = 1.0;
#endif
#ifdef USE_CLEARCOAT
	material.clearcoat = clearcoat;
	material.clearcoatRoughness = clearcoatRoughness;
	material.clearcoatF0 = vec3( 0.04 );
	material.clearcoatF90 = 1.0;
	#ifdef USE_CLEARCOATMAP
		material.clearcoat *= texture2D( clearcoatMap, vClearcoatMapUv ).x;
	#endif
	#ifdef USE_CLEARCOAT_ROUGHNESSMAP
		material.clearcoatRoughness *= texture2D( clearcoatRoughnessMap, vClearcoatRoughnessMapUv ).y;
	#endif
	material.clearcoat = saturate( material.clearcoat );	material.clearcoatRoughness = max( material.clearcoatRoughness, 0.0525 );
	material.clearcoatRoughness += geometryRoughness;
	material.clearcoatRoughness = min( material.clearcoatRoughness, 1.0 );
#endif
#ifdef USE_DISPERSION
	material.dispersion = dispersion;
#endif
#ifdef USE_IRIDESCENCE
	material.iridescence = iridescence;
	material.iridescenceIOR = iridescenceIOR;
	#ifdef USE_IRIDESCENCEMAP
		material.iridescence *= texture2D( iridescenceMap, vIridescenceMapUv ).r;
	#endif
	#ifdef USE_IRIDESCENCE_THICKNESSMAP
		material.iridescenceThickness = (iridescenceThicknessMaximum - iridescenceThicknessMinimum) * texture2D( iridescenceThicknessMap, vIridescenceThicknessMapUv ).g + iridescenceThicknessMinimum;
	#else
		material.iridescenceThickness = iridescenceThicknessMaximum;
	#endif
#endif
#ifdef USE_SHEEN
	material.sheenColor = sheenColor;
	#ifdef USE_SHEEN_COLORMAP
		material.sheenColor *= texture2D( sheenColorMap, vSheenColorMapUv ).rgb;
	#endif
	material.sheenRoughness = clamp( sheenRoughness, 0.0001, 1.0 );
	#ifdef USE_SHEEN_ROUGHNESSMAP
		material.sheenRoughness *= texture2D( sheenRoughnessMap, vSheenRoughnessMapUv ).a;
	#endif
#endif
#ifdef USE_ANISOTROPY
	#ifdef USE_ANISOTROPYMAP
		mat2 anisotropyMat = mat2( anisotropyVector.x, anisotropyVector.y, - anisotropyVector.y, anisotropyVector.x );
		vec3 anisotropyPolar = texture2D( anisotropyMap, vAnisotropyMapUv ).rgb;
		vec2 anisotropyV = anisotropyMat * normalize( 2.0 * anisotropyPolar.rg - vec2( 1.0 ) ) * anisotropyPolar.b;
	#else
		vec2 anisotropyV = anisotropyVector;
	#endif
	material.anisotropy = length( anisotropyV );
	if( material.anisotropy == 0.0 ) {
		anisotropyV = vec2( 1.0, 0.0 );
	} else {
		anisotropyV /= material.anisotropy;
		material.anisotropy = saturate( material.anisotropy );
	}
	material.alphaT = mix( pow2( material.roughness ), 1.0, pow2( material.anisotropy ) );
	material.anisotropyT = tbn[ 0 ] * anisotropyV.x + tbn[ 1 ] * anisotropyV.y;
	material.anisotropyB = tbn[ 1 ] * anisotropyV.x - tbn[ 0 ] * anisotropyV.y;
#endif`,t1=`uniform sampler2D dfgLUT;
struct PhysicalMaterial {
	vec3 diffuseColor;
	vec3 diffuseContribution;
	vec3 specularColor;
	vec3 specularColorBlended;
	float roughness;
	float metalness;
	float specularF90;
	float dispersion;
	#ifdef USE_CLEARCOAT
		float clearcoat;
		float clearcoatRoughness;
		vec3 clearcoatF0;
		float clearcoatF90;
	#endif
	#ifdef USE_IRIDESCENCE
		float iridescence;
		float iridescenceIOR;
		float iridescenceThickness;
		vec3 iridescenceFresnel;
		vec3 iridescenceF0;
		vec3 iridescenceFresnelDielectric;
		vec3 iridescenceFresnelMetallic;
	#endif
	#ifdef USE_SHEEN
		vec3 sheenColor;
		float sheenRoughness;
	#endif
	#ifdef IOR
		float ior;
	#endif
	#ifdef USE_TRANSMISSION
		float transmission;
		float transmissionAlpha;
		float thickness;
		float attenuationDistance;
		vec3 attenuationColor;
	#endif
	#ifdef USE_ANISOTROPY
		float anisotropy;
		float alphaT;
		vec3 anisotropyT;
		vec3 anisotropyB;
	#endif
};
vec3 clearcoatSpecularDirect = vec3( 0.0 );
vec3 clearcoatSpecularIndirect = vec3( 0.0 );
vec3 sheenSpecularDirect = vec3( 0.0 );
vec3 sheenSpecularIndirect = vec3(0.0 );
vec3 Schlick_to_F0( const in vec3 f, const in float f90, const in float dotVH ) {
    float x = clamp( 1.0 - dotVH, 0.0, 1.0 );
    float x2 = x * x;
    float x5 = clamp( x * x2 * x2, 0.0, 0.9999 );
    return ( f - vec3( f90 ) * x5 ) / ( 1.0 - x5 );
}
float V_GGX_SmithCorrelated( const in float alpha, const in float dotNL, const in float dotNV ) {
	float a2 = pow2( alpha );
	float gv = dotNL * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNV ) );
	float gl = dotNV * sqrt( a2 + ( 1.0 - a2 ) * pow2( dotNL ) );
	return 0.5 / max( gv + gl, EPSILON );
}
float D_GGX( const in float alpha, const in float dotNH ) {
	float a2 = pow2( alpha );
	float denom = pow2( dotNH ) * ( a2 - 1.0 ) + 1.0;
	return RECIPROCAL_PI * a2 / pow2( denom );
}
#ifdef USE_ANISOTROPY
	float V_GGX_SmithCorrelated_Anisotropic( const in float alphaT, const in float alphaB, const in float dotTV, const in float dotBV, const in float dotTL, const in float dotBL, const in float dotNV, const in float dotNL ) {
		float gv = dotNL * length( vec3( alphaT * dotTV, alphaB * dotBV, dotNV ) );
		float gl = dotNV * length( vec3( alphaT * dotTL, alphaB * dotBL, dotNL ) );
		float v = 0.5 / ( gv + gl );
		return v;
	}
	float D_GGX_Anisotropic( const in float alphaT, const in float alphaB, const in float dotNH, const in float dotTH, const in float dotBH ) {
		float a2 = alphaT * alphaB;
		highp vec3 v = vec3( alphaB * dotTH, alphaT * dotBH, a2 * dotNH );
		highp float v2 = dot( v, v );
		float w2 = a2 / v2;
		return RECIPROCAL_PI * a2 * pow2 ( w2 );
	}
#endif
#ifdef USE_CLEARCOAT
	vec3 BRDF_GGX_Clearcoat( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material) {
		vec3 f0 = material.clearcoatF0;
		float f90 = material.clearcoatF90;
		float roughness = material.clearcoatRoughness;
		float alpha = pow2( roughness );
		vec3 halfDir = normalize( lightDir + viewDir );
		float dotNL = saturate( dot( normal, lightDir ) );
		float dotNV = saturate( dot( normal, viewDir ) );
		float dotNH = saturate( dot( normal, halfDir ) );
		float dotVH = saturate( dot( viewDir, halfDir ) );
		vec3 F = F_Schlick( f0, f90, dotVH );
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
		return F * ( V * D );
	}
#endif
vec3 BRDF_GGX( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 f0 = material.specularColorBlended;
	float f90 = material.specularF90;
	float roughness = material.roughness;
	float alpha = pow2( roughness );
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float dotVH = saturate( dot( viewDir, halfDir ) );
	vec3 F = F_Schlick( f0, f90, dotVH );
	#ifdef USE_IRIDESCENCE
		F = mix( F, material.iridescenceFresnel, material.iridescence );
	#endif
	#ifdef USE_ANISOTROPY
		float dotTL = dot( material.anisotropyT, lightDir );
		float dotTV = dot( material.anisotropyT, viewDir );
		float dotTH = dot( material.anisotropyT, halfDir );
		float dotBL = dot( material.anisotropyB, lightDir );
		float dotBV = dot( material.anisotropyB, viewDir );
		float dotBH = dot( material.anisotropyB, halfDir );
		float V = V_GGX_SmithCorrelated_Anisotropic( material.alphaT, alpha, dotTV, dotBV, dotTL, dotBL, dotNV, dotNL );
		float D = D_GGX_Anisotropic( material.alphaT, alpha, dotNH, dotTH, dotBH );
	#else
		float V = V_GGX_SmithCorrelated( alpha, dotNL, dotNV );
		float D = D_GGX( alpha, dotNH );
	#endif
	return F * ( V * D );
}
vec2 LTC_Uv( const in vec3 N, const in vec3 V, const in float roughness ) {
	const float LUT_SIZE = 64.0;
	const float LUT_SCALE = ( LUT_SIZE - 1.0 ) / LUT_SIZE;
	const float LUT_BIAS = 0.5 / LUT_SIZE;
	float dotNV = saturate( dot( N, V ) );
	vec2 uv = vec2( roughness, sqrt( 1.0 - dotNV ) );
	uv = uv * LUT_SCALE + LUT_BIAS;
	return uv;
}
float LTC_ClippedSphereFormFactor( const in vec3 f ) {
	float l = length( f );
	return max( ( l * l + f.z ) / ( l + 1.0 ), 0.0 );
}
vec3 LTC_EdgeVectorFormFactor( const in vec3 v1, const in vec3 v2 ) {
	float x = dot( v1, v2 );
	float y = abs( x );
	float a = 0.8543985 + ( 0.4965155 + 0.0145206 * y ) * y;
	float b = 3.4175940 + ( 4.1616724 + y ) * y;
	float v = a / b;
	float theta_sintheta = ( x > 0.0 ) ? v : 0.5 * inversesqrt( max( 1.0 - x * x, 1e-7 ) ) - v;
	return cross( v1, v2 ) * theta_sintheta;
}
vec3 LTC_Evaluate( const in vec3 N, const in vec3 V, const in vec3 P, const in mat3 mInv, const in vec3 rectCoords[ 4 ] ) {
	vec3 v1 = rectCoords[ 1 ] - rectCoords[ 0 ];
	vec3 v2 = rectCoords[ 3 ] - rectCoords[ 0 ];
	vec3 lightNormal = cross( v1, v2 );
	if( dot( lightNormal, P - rectCoords[ 0 ] ) < 0.0 ) return vec3( 0.0 );
	vec3 T1, T2;
	T1 = normalize( V - N * dot( V, N ) );
	T2 = - cross( N, T1 );
	mat3 mat = mInv * transpose( mat3( T1, T2, N ) );
	vec3 coords[ 4 ];
	coords[ 0 ] = mat * ( rectCoords[ 0 ] - P );
	coords[ 1 ] = mat * ( rectCoords[ 1 ] - P );
	coords[ 2 ] = mat * ( rectCoords[ 2 ] - P );
	coords[ 3 ] = mat * ( rectCoords[ 3 ] - P );
	coords[ 0 ] = normalize( coords[ 0 ] );
	coords[ 1 ] = normalize( coords[ 1 ] );
	coords[ 2 ] = normalize( coords[ 2 ] );
	coords[ 3 ] = normalize( coords[ 3 ] );
	vec3 vectorFormFactor = vec3( 0.0 );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 0 ], coords[ 1 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 1 ], coords[ 2 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 2 ], coords[ 3 ] );
	vectorFormFactor += LTC_EdgeVectorFormFactor( coords[ 3 ], coords[ 0 ] );
	float result = LTC_ClippedSphereFormFactor( vectorFormFactor );
	return vec3( result );
}
#if defined( USE_SHEEN )
float D_Charlie( float roughness, float dotNH ) {
	float alpha = pow2( roughness );
	float invAlpha = 1.0 / alpha;
	float cos2h = dotNH * dotNH;
	float sin2h = max( 1.0 - cos2h, 0.0078125 );
	return ( 2.0 + invAlpha ) * pow( sin2h, invAlpha * 0.5 ) / ( 2.0 * PI );
}
float V_Neubelt( float dotNV, float dotNL ) {
	return saturate( 1.0 / ( 4.0 * ( dotNL + dotNV - dotNL * dotNV ) ) );
}
vec3 BRDF_Sheen( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, vec3 sheenColor, const in float sheenRoughness ) {
	vec3 halfDir = normalize( lightDir + viewDir );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	float dotNH = saturate( dot( normal, halfDir ) );
	float D = D_Charlie( sheenRoughness, dotNH );
	float V = V_Neubelt( dotNV, dotNL );
	return sheenColor * ( D * V );
}
#endif
float IBLSheenBRDF( const in vec3 normal, const in vec3 viewDir, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	float r2 = roughness * roughness;
	float rInv = 1.0 / ( roughness + 0.1 );
	float a = -1.9362 + 1.0678 * roughness + 0.4573 * r2 - 0.8469 * rInv;
	float b = -0.6014 + 0.5538 * roughness - 0.4670 * r2 - 0.1255 * rInv;
	float DG = exp( a * dotNV + b );
	return saturate( DG );
}
vec3 EnvironmentBRDF( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness ) {
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	return specularColor * fab.x + specularF90 * fab.y;
}
#ifdef USE_IRIDESCENCE
void computeMultiscatteringIridescence( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float iridescence, const in vec3 iridescenceF0, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#else
void computeMultiscattering( const in vec3 normal, const in vec3 viewDir, const in vec3 specularColor, const in float specularF90, const in float roughness, inout vec3 singleScatter, inout vec3 multiScatter ) {
#endif
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 fab = texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg;
	#ifdef USE_IRIDESCENCE
		vec3 Fr = mix( specularColor, iridescenceF0, iridescence );
	#else
		vec3 Fr = specularColor;
	#endif
	vec3 FssEss = Fr * fab.x + specularF90 * fab.y;
	float Ess = fab.x + fab.y;
	float Ems = 1.0 - Ess;
	vec3 Favg = Fr + ( 1.0 - Fr ) * 0.047619;	vec3 Fms = FssEss * Favg / ( 1.0 - Ems * Favg );
	singleScatter += FssEss;
	multiScatter += Fms * Ems;
}
vec3 BRDF_GGX_Multiscatter( const in vec3 lightDir, const in vec3 viewDir, const in vec3 normal, const in PhysicalMaterial material ) {
	vec3 singleScatter = BRDF_GGX( lightDir, viewDir, normal, material );
	float dotNL = saturate( dot( normal, lightDir ) );
	float dotNV = saturate( dot( normal, viewDir ) );
	vec2 dfgV = texture2D( dfgLUT, vec2( material.roughness, dotNV ) ).rg;
	vec2 dfgL = texture2D( dfgLUT, vec2( material.roughness, dotNL ) ).rg;
	vec3 FssEss_V = material.specularColorBlended * dfgV.x + material.specularF90 * dfgV.y;
	vec3 FssEss_L = material.specularColorBlended * dfgL.x + material.specularF90 * dfgL.y;
	float Ess_V = dfgV.x + dfgV.y;
	float Ess_L = dfgL.x + dfgL.y;
	float Ems_V = 1.0 - Ess_V;
	float Ems_L = 1.0 - Ess_L;
	vec3 Favg = material.specularColorBlended + ( 1.0 - material.specularColorBlended ) * 0.047619;
	vec3 Fms = FssEss_V * FssEss_L * Favg / ( 1.0 - Ems_V * Ems_L * Favg + EPSILON );
	float compensationFactor = Ems_V * Ems_L;
	vec3 multiScatter = Fms * compensationFactor;
	return singleScatter + multiScatter;
}
#if NUM_RECT_AREA_LIGHTS > 0
	void RE_Direct_RectArea_Physical( const in RectAreaLight rectAreaLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
		vec3 normal = geometryNormal;
		vec3 viewDir = geometryViewDir;
		vec3 position = geometryPosition;
		vec3 lightPos = rectAreaLight.position;
		vec3 halfWidth = rectAreaLight.halfWidth;
		vec3 halfHeight = rectAreaLight.halfHeight;
		vec3 lightColor = rectAreaLight.color;
		float roughness = material.roughness;
		vec3 rectCoords[ 4 ];
		rectCoords[ 0 ] = lightPos + halfWidth - halfHeight;		rectCoords[ 1 ] = lightPos - halfWidth - halfHeight;
		rectCoords[ 2 ] = lightPos - halfWidth + halfHeight;
		rectCoords[ 3 ] = lightPos + halfWidth + halfHeight;
		vec2 uv = LTC_Uv( normal, viewDir, roughness );
		vec4 t1 = texture2D( ltc_1, uv );
		vec4 t2 = texture2D( ltc_2, uv );
		mat3 mInv = mat3(
			vec3( t1.x, 0, t1.y ),
			vec3(    0, 1,    0 ),
			vec3( t1.z, 0, t1.w )
		);
		vec3 fresnel = ( material.specularColorBlended * t2.x + ( vec3( 1.0 ) - material.specularColorBlended ) * t2.y );
		reflectedLight.directSpecular += lightColor * fresnel * LTC_Evaluate( normal, viewDir, position, mInv, rectCoords );
		reflectedLight.directDiffuse += lightColor * material.diffuseContribution * LTC_Evaluate( normal, viewDir, position, mat3( 1.0 ), rectCoords );
	}
#endif
void RE_Direct_Physical( const in IncidentLight directLight, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	float dotNL = saturate( dot( geometryNormal, directLight.direction ) );
	vec3 irradiance = dotNL * directLight.color;
	#ifdef USE_CLEARCOAT
		float dotNLcc = saturate( dot( geometryClearcoatNormal, directLight.direction ) );
		vec3 ccIrradiance = dotNLcc * directLight.color;
		clearcoatSpecularDirect += ccIrradiance * BRDF_GGX_Clearcoat( directLight.direction, geometryViewDir, geometryClearcoatNormal, material );
	#endif
	#ifdef USE_SHEEN
 
 		sheenSpecularDirect += irradiance * BRDF_Sheen( directLight.direction, geometryViewDir, geometryNormal, material.sheenColor, material.sheenRoughness );
 
 		float sheenAlbedoV = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
 		float sheenAlbedoL = IBLSheenBRDF( geometryNormal, directLight.direction, material.sheenRoughness );
 
 		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * max( sheenAlbedoV, sheenAlbedoL );
 
 		irradiance *= sheenEnergyComp;
 
 	#endif
	reflectedLight.directSpecular += irradiance * BRDF_GGX_Multiscatter( directLight.direction, geometryViewDir, geometryNormal, material );
	reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution );
}
void RE_IndirectDiffuse_Physical( const in vec3 irradiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight ) {
	vec3 diffuse = irradiance * BRDF_Lambert( material.diffuseContribution );
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		diffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectDiffuse += diffuse;
}
void RE_IndirectSpecular_Physical( const in vec3 radiance, const in vec3 irradiance, const in vec3 clearcoatRadiance, const in vec3 geometryPosition, const in vec3 geometryNormal, const in vec3 geometryViewDir, const in vec3 geometryClearcoatNormal, const in PhysicalMaterial material, inout ReflectedLight reflectedLight) {
	#ifdef USE_CLEARCOAT
		clearcoatSpecularIndirect += clearcoatRadiance * EnvironmentBRDF( geometryClearcoatNormal, geometryViewDir, material.clearcoatF0, material.clearcoatF90, material.clearcoatRoughness );
	#endif
	#ifdef USE_SHEEN
		sheenSpecularIndirect += irradiance * material.sheenColor * IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness ) * RECIPROCAL_PI;
 	#endif
	vec3 singleScatteringDielectric = vec3( 0.0 );
	vec3 multiScatteringDielectric = vec3( 0.0 );
	vec3 singleScatteringMetallic = vec3( 0.0 );
	vec3 multiScatteringMetallic = vec3( 0.0 );
	#ifdef USE_IRIDESCENCE
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.iridescence, material.iridescenceFresnelDielectric, material.roughness, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscatteringIridescence( geometryNormal, geometryViewDir, material.diffuseColor, material.specularF90, material.iridescence, material.iridescenceFresnelMetallic, material.roughness, singleScatteringMetallic, multiScatteringMetallic );
	#else
		computeMultiscattering( geometryNormal, geometryViewDir, material.specularColor, material.specularF90, material.roughness, singleScatteringDielectric, multiScatteringDielectric );
		computeMultiscattering( geometryNormal, geometryViewDir, material.diffuseColor, material.specularF90, material.roughness, singleScatteringMetallic, multiScatteringMetallic );
	#endif
	vec3 singleScattering = mix( singleScatteringDielectric, singleScatteringMetallic, material.metalness );
	vec3 multiScattering = mix( multiScatteringDielectric, multiScatteringMetallic, material.metalness );
	vec3 totalScatteringDielectric = singleScatteringDielectric + multiScatteringDielectric;
	vec3 diffuse = material.diffuseContribution * ( 1.0 - totalScatteringDielectric );
	vec3 cosineWeightedIrradiance = irradiance * RECIPROCAL_PI;
	vec3 indirectSpecular = radiance * singleScattering;
	indirectSpecular += multiScattering * cosineWeightedIrradiance;
	vec3 indirectDiffuse = diffuse * cosineWeightedIrradiance;
	#ifdef USE_SHEEN
		float sheenAlbedo = IBLSheenBRDF( geometryNormal, geometryViewDir, material.sheenRoughness );
		float sheenEnergyComp = 1.0 - max3( material.sheenColor ) * sheenAlbedo;
		indirectSpecular *= sheenEnergyComp;
		indirectDiffuse *= sheenEnergyComp;
	#endif
	reflectedLight.indirectSpecular += indirectSpecular;
	reflectedLight.indirectDiffuse += indirectDiffuse;
}
#define RE_Direct				RE_Direct_Physical
#define RE_Direct_RectArea		RE_Direct_RectArea_Physical
#define RE_IndirectDiffuse		RE_IndirectDiffuse_Physical
#define RE_IndirectSpecular		RE_IndirectSpecular_Physical
float computeSpecularOcclusion( const in float dotNV, const in float ambientOcclusion, const in float roughness ) {
	return saturate( pow( dotNV + ambientOcclusion, exp2( - 16.0 * roughness - 1.0 ) ) - 1.0 + ambientOcclusion );
}`,n1=`
vec3 geometryPosition = - vViewPosition;
vec3 geometryNormal = normal;
vec3 geometryViewDir = ( isOrthographic ) ? vec3( 0, 0, 1 ) : normalize( vViewPosition );
vec3 geometryClearcoatNormal = vec3( 0.0 );
#ifdef USE_CLEARCOAT
	geometryClearcoatNormal = clearcoatNormal;
#endif
#ifdef USE_IRIDESCENCE
	float dotNVi = saturate( dot( normal, geometryViewDir ) );
	if ( material.iridescenceThickness == 0.0 ) {
		material.iridescence = 0.0;
	} else {
		material.iridescence = saturate( material.iridescence );
	}
	if ( material.iridescence > 0.0 ) {
		material.iridescenceFresnelDielectric = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.specularColor );
		material.iridescenceFresnelMetallic = evalIridescence( 1.0, material.iridescenceIOR, dotNVi, material.iridescenceThickness, material.diffuseColor );
		material.iridescenceFresnel = mix( material.iridescenceFresnelDielectric, material.iridescenceFresnelMetallic, material.metalness );
		material.iridescenceF0 = Schlick_to_F0( material.iridescenceFresnel, 1.0, dotNVi );
	}
#endif
IncidentLight directLight;
#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )
	PointLight pointLight;
	#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
	PointLightShadow pointLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {
		pointLight = pointLights[ i ];
		getPointLightInfo( pointLight, geometryPosition, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_POINT_LIGHT_SHADOWS ) && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
		pointLightShadow = pointLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getPointShadow( pointShadowMap[ i ], pointLightShadow.shadowMapSize, pointLightShadow.shadowIntensity, pointLightShadow.shadowBias, pointLightShadow.shadowRadius, vPointShadowCoord[ i ], pointLightShadow.shadowCameraNear, pointLightShadow.shadowCameraFar ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_SPOT_LIGHTS > 0 ) && defined( RE_Direct )
	SpotLight spotLight;
	vec4 spotColor;
	vec3 spotLightCoord;
	bool inSpotLightMap;
	#if defined( USE_SHADOWMAP ) && NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHTS; i ++ ) {
		spotLight = spotLights[ i ];
		getSpotLightInfo( spotLight, geometryPosition, directLight );
		#if ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#define SPOT_LIGHT_MAP_INDEX UNROLLED_LOOP_INDEX
		#elif ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		#define SPOT_LIGHT_MAP_INDEX NUM_SPOT_LIGHT_MAPS
		#else
		#define SPOT_LIGHT_MAP_INDEX ( UNROLLED_LOOP_INDEX - NUM_SPOT_LIGHT_SHADOWS + NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS )
		#endif
		#if ( SPOT_LIGHT_MAP_INDEX < NUM_SPOT_LIGHT_MAPS )
			spotLightCoord = vSpotLightCoord[ i ].xyz / vSpotLightCoord[ i ].w;
			inSpotLightMap = all( lessThan( abs( spotLightCoord * 2. - 1. ), vec3( 1.0 ) ) );
			spotColor = texture2D( spotLightMap[ SPOT_LIGHT_MAP_INDEX ], spotLightCoord.xy );
			directLight.color = inSpotLightMap ? directLight.color * spotColor.rgb : directLight.color;
		#endif
		#undef SPOT_LIGHT_MAP_INDEX
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
		spotLightShadow = spotLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ], spotLightShadow.shadowMapSize, spotLightShadow.shadowIntensity, spotLightShadow.shadowBias, spotLightShadow.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_DIR_LIGHTS > 0 ) && defined( RE_Direct )
	DirectionalLight directionalLight;
	#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLightShadow;
	#endif
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHTS; i ++ ) {
		directionalLight = directionalLights[ i ];
		getDirectionalLightInfo( directionalLight, directLight );
		#if defined( USE_SHADOWMAP ) && ( UNROLLED_LOOP_INDEX < NUM_DIR_LIGHT_SHADOWS )
		directionalLightShadow = directionalLightShadows[ i ];
		directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
		#endif
		RE_Direct( directLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if ( NUM_RECT_AREA_LIGHTS > 0 ) && defined( RE_Direct_RectArea )
	RectAreaLight rectAreaLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_RECT_AREA_LIGHTS; i ++ ) {
		rectAreaLight = rectAreaLights[ i ];
		RE_Direct_RectArea( rectAreaLight, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
	}
	#pragma unroll_loop_end
#endif
#if defined( RE_IndirectDiffuse )
	vec3 iblIrradiance = vec3( 0.0 );
	vec3 irradiance = getAmbientLightIrradiance( ambientLightColor );
	#if defined( USE_LIGHT_PROBES )
		irradiance += getLightProbeIrradiance( lightProbe, geometryNormal );
	#endif
	#if ( NUM_HEMI_LIGHTS > 0 )
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_HEMI_LIGHTS; i ++ ) {
			irradiance += getHemisphereLightIrradiance( hemisphereLights[ i ], geometryNormal );
		}
		#pragma unroll_loop_end
	#endif
#endif
#if defined( RE_IndirectSpecular )
	vec3 radiance = vec3( 0.0 );
	vec3 clearcoatRadiance = vec3( 0.0 );
#endif`,i1=`#if defined( RE_IndirectDiffuse )
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		vec3 lightMapIrradiance = lightMapTexel.rgb * lightMapIntensity;
		irradiance += lightMapIrradiance;
	#endif
	#if defined( USE_ENVMAP ) && defined( STANDARD ) && defined( ENVMAP_TYPE_CUBE_UV )
		iblIrradiance += getIBLIrradiance( geometryNormal );
	#endif
#endif
#if defined( USE_ENVMAP ) && defined( RE_IndirectSpecular )
	#ifdef USE_ANISOTROPY
		radiance += getIBLAnisotropyRadiance( geometryViewDir, geometryNormal, material.roughness, material.anisotropyB, material.anisotropy );
	#else
		radiance += getIBLRadiance( geometryViewDir, geometryNormal, material.roughness );
	#endif
	#ifdef USE_CLEARCOAT
		clearcoatRadiance += getIBLRadiance( geometryViewDir, geometryClearcoatNormal, material.clearcoatRoughness );
	#endif
#endif`,a1=`#if defined( RE_IndirectDiffuse )
	RE_IndirectDiffuse( irradiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif
#if defined( RE_IndirectSpecular )
	RE_IndirectSpecular( radiance, iblIrradiance, clearcoatRadiance, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight );
#endif`,r1=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	gl_FragDepth = vIsPerspective == 0.0 ? gl_FragCoord.z : log2( vFragDepth ) * logDepthBufFC * 0.5;
#endif`,s1=`#if defined( USE_LOGARITHMIC_DEPTH_BUFFER )
	uniform float logDepthBufFC;
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,o1=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	varying float vFragDepth;
	varying float vIsPerspective;
#endif`,l1=`#ifdef USE_LOGARITHMIC_DEPTH_BUFFER
	vFragDepth = 1.0 + gl_Position.w;
	vIsPerspective = float( isPerspectiveMatrix( projectionMatrix ) );
#endif`,c1=`#ifdef USE_MAP
	vec4 sampledDiffuseColor = texture2D( map, vMapUv );
	#ifdef DECODE_VIDEO_TEXTURE
		sampledDiffuseColor = sRGBTransferEOTF( sampledDiffuseColor );
	#endif
	diffuseColor *= sampledDiffuseColor;
#endif`,u1=`#ifdef USE_MAP
	uniform sampler2D map;
#endif`,f1=`#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
	#if defined( USE_POINTS_UV )
		vec2 uv = vUv;
	#else
		vec2 uv = ( uvTransform * vec3( gl_PointCoord.x, 1.0 - gl_PointCoord.y, 1 ) ).xy;
	#endif
#endif
#ifdef USE_MAP
	diffuseColor *= texture2D( map, uv );
#endif
#ifdef USE_ALPHAMAP
	diffuseColor.a *= texture2D( alphaMap, uv ).g;
#endif`,d1=`#if defined( USE_POINTS_UV )
	varying vec2 vUv;
#else
	#if defined( USE_MAP ) || defined( USE_ALPHAMAP )
		uniform mat3 uvTransform;
	#endif
#endif
#ifdef USE_MAP
	uniform sampler2D map;
#endif
#ifdef USE_ALPHAMAP
	uniform sampler2D alphaMap;
#endif`,h1=`float metalnessFactor = metalness;
#ifdef USE_METALNESSMAP
	vec4 texelMetalness = texture2D( metalnessMap, vMetalnessMapUv );
	metalnessFactor *= texelMetalness.b;
#endif`,p1=`#ifdef USE_METALNESSMAP
	uniform sampler2D metalnessMap;
#endif`,m1=`#ifdef USE_INSTANCING_MORPH
	float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	float morphTargetBaseInfluence = texelFetch( morphTexture, ivec2( 0, gl_InstanceID ), 0 ).r;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		morphTargetInfluences[i] =  texelFetch( morphTexture, ivec2( i + 1, gl_InstanceID ), 0 ).r;
	}
#endif`,v1=`#if defined( USE_MORPHCOLORS )
	vColor *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		#if defined( USE_COLOR_ALPHA )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ) * morphTargetInfluences[ i ];
		#elif defined( USE_COLOR )
			if ( morphTargetInfluences[ i ] != 0.0 ) vColor += getMorph( gl_VertexID, i, 2 ).rgb * morphTargetInfluences[ i ];
		#endif
	}
#endif`,g1=`#ifdef USE_MORPHNORMALS
	objectNormal *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) objectNormal += getMorph( gl_VertexID, i, 1 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,_1=`#ifdef USE_MORPHTARGETS
	#ifndef USE_INSTANCING_MORPH
		uniform float morphTargetBaseInfluence;
		uniform float morphTargetInfluences[ MORPHTARGETS_COUNT ];
	#endif
	uniform sampler2DArray morphTargetsTexture;
	uniform ivec2 morphTargetsTextureSize;
	vec4 getMorph( const in int vertexIndex, const in int morphTargetIndex, const in int offset ) {
		int texelIndex = vertexIndex * MORPHTARGETS_TEXTURE_STRIDE + offset;
		int y = texelIndex / morphTargetsTextureSize.x;
		int x = texelIndex - y * morphTargetsTextureSize.x;
		ivec3 morphUV = ivec3( x, y, morphTargetIndex );
		return texelFetch( morphTargetsTexture, morphUV, 0 );
	}
#endif`,E1=`#ifdef USE_MORPHTARGETS
	transformed *= morphTargetBaseInfluence;
	for ( int i = 0; i < MORPHTARGETS_COUNT; i ++ ) {
		if ( morphTargetInfluences[ i ] != 0.0 ) transformed += getMorph( gl_VertexID, i, 0 ).xyz * morphTargetInfluences[ i ];
	}
#endif`,S1=`float faceDirection = gl_FrontFacing ? 1.0 : - 1.0;
#ifdef FLAT_SHADED
	vec3 fdx = dFdx( vViewPosition );
	vec3 fdy = dFdy( vViewPosition );
	vec3 normal = normalize( cross( fdx, fdy ) );
#else
	vec3 normal = normalize( vNormal );
	#ifdef DOUBLE_SIDED
		normal *= faceDirection;
	#endif
#endif
#if defined( USE_NORMALMAP_TANGENTSPACE ) || defined( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY )
	#ifdef USE_TANGENT
		mat3 tbn = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn = getTangentFrame( - vViewPosition, normal,
		#if defined( USE_NORMALMAP )
			vNormalMapUv
		#elif defined( USE_CLEARCOAT_NORMALMAP )
			vClearcoatNormalMapUv
		#else
			vUv
		#endif
		);
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn[0] *= faceDirection;
		tbn[1] *= faceDirection;
	#endif
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	#ifdef USE_TANGENT
		mat3 tbn2 = mat3( normalize( vTangent ), normalize( vBitangent ), normal );
	#else
		mat3 tbn2 = getTangentFrame( - vViewPosition, normal, vClearcoatNormalMapUv );
	#endif
	#if defined( DOUBLE_SIDED ) && ! defined( FLAT_SHADED )
		tbn2[0] *= faceDirection;
		tbn2[1] *= faceDirection;
	#endif
#endif
vec3 nonPerturbedNormal = normal;`,x1=`#ifdef USE_NORMALMAP_OBJECTSPACE
	normal = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	#ifdef FLIP_SIDED
		normal = - normal;
	#endif
	#ifdef DOUBLE_SIDED
		normal = normal * faceDirection;
	#endif
	normal = normalize( normalMatrix * normal );
#elif defined( USE_NORMALMAP_TANGENTSPACE )
	vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;
	mapN.xy *= normalScale;
	normal = normalize( tbn * mapN );
#elif defined( USE_BUMPMAP )
	normal = perturbNormalArb( - vViewPosition, normal, dHdxy_fwd(), faceDirection );
#endif`,T1=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,M1=`#ifndef FLAT_SHADED
	varying vec3 vNormal;
	#ifdef USE_TANGENT
		varying vec3 vTangent;
		varying vec3 vBitangent;
	#endif
#endif`,y1=`#ifndef FLAT_SHADED
	vNormal = normalize( transformedNormal );
	#ifdef USE_TANGENT
		vTangent = normalize( transformedTangent );
		vBitangent = normalize( cross( vNormal, vTangent ) * tangent.w );
	#endif
#endif`,b1=`#ifdef USE_NORMALMAP
	uniform sampler2D normalMap;
	uniform vec2 normalScale;
#endif
#ifdef USE_NORMALMAP_OBJECTSPACE
	uniform mat3 normalMatrix;
#endif
#if ! defined ( USE_TANGENT ) && ( defined ( USE_NORMALMAP_TANGENTSPACE ) || defined ( USE_CLEARCOAT_NORMALMAP ) || defined( USE_ANISOTROPY ) )
	mat3 getTangentFrame( vec3 eye_pos, vec3 surf_norm, vec2 uv ) {
		vec3 q0 = dFdx( eye_pos.xyz );
		vec3 q1 = dFdy( eye_pos.xyz );
		vec2 st0 = dFdx( uv.st );
		vec2 st1 = dFdy( uv.st );
		vec3 N = surf_norm;
		vec3 q1perp = cross( q1, N );
		vec3 q0perp = cross( N, q0 );
		vec3 T = q1perp * st0.x + q0perp * st1.x;
		vec3 B = q1perp * st0.y + q0perp * st1.y;
		float det = max( dot( T, T ), dot( B, B ) );
		float scale = ( det == 0.0 ) ? 0.0 : inversesqrt( det );
		return mat3( T * scale, B * scale, N );
	}
#endif`,A1=`#ifdef USE_CLEARCOAT
	vec3 clearcoatNormal = nonPerturbedNormal;
#endif`,R1=`#ifdef USE_CLEARCOAT_NORMALMAP
	vec3 clearcoatMapN = texture2D( clearcoatNormalMap, vClearcoatNormalMapUv ).xyz * 2.0 - 1.0;
	clearcoatMapN.xy *= clearcoatNormalScale;
	clearcoatNormal = normalize( tbn2 * clearcoatMapN );
#endif`,C1=`#ifdef USE_CLEARCOATMAP
	uniform sampler2D clearcoatMap;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform sampler2D clearcoatNormalMap;
	uniform vec2 clearcoatNormalScale;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform sampler2D clearcoatRoughnessMap;
#endif`,U1=`#ifdef USE_IRIDESCENCEMAP
	uniform sampler2D iridescenceMap;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform sampler2D iridescenceThicknessMap;
#endif`,D1=`#ifdef OPAQUE
diffuseColor.a = 1.0;
#endif
#ifdef USE_TRANSMISSION
diffuseColor.a *= material.transmissionAlpha;
#endif
gl_FragColor = vec4( outgoingLight, diffuseColor.a );`,w1=`vec3 packNormalToRGB( const in vec3 normal ) {
	return normalize( normal ) * 0.5 + 0.5;
}
vec3 unpackRGBToNormal( const in vec3 rgb ) {
	return 2.0 * rgb.xyz - 1.0;
}
const float PackUpscale = 256. / 255.;const float UnpackDownscale = 255. / 256.;const float ShiftRight8 = 1. / 256.;
const float Inv255 = 1. / 255.;
const vec4 PackFactors = vec4( 1.0, 256.0, 256.0 * 256.0, 256.0 * 256.0 * 256.0 );
const vec2 UnpackFactors2 = vec2( UnpackDownscale, 1.0 / PackFactors.g );
const vec3 UnpackFactors3 = vec3( UnpackDownscale / PackFactors.rg, 1.0 / PackFactors.b );
const vec4 UnpackFactors4 = vec4( UnpackDownscale / PackFactors.rgb, 1.0 / PackFactors.a );
vec4 packDepthToRGBA( const in float v ) {
	if( v <= 0.0 )
		return vec4( 0., 0., 0., 0. );
	if( v >= 1.0 )
		return vec4( 1., 1., 1., 1. );
	float vuf;
	float af = modf( v * PackFactors.a, vuf );
	float bf = modf( vuf * ShiftRight8, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec4( vuf * Inv255, gf * PackUpscale, bf * PackUpscale, af );
}
vec3 packDepthToRGB( const in float v ) {
	if( v <= 0.0 )
		return vec3( 0., 0., 0. );
	if( v >= 1.0 )
		return vec3( 1., 1., 1. );
	float vuf;
	float bf = modf( v * PackFactors.b, vuf );
	float gf = modf( vuf * ShiftRight8, vuf );
	return vec3( vuf * Inv255, gf * PackUpscale, bf );
}
vec2 packDepthToRG( const in float v ) {
	if( v <= 0.0 )
		return vec2( 0., 0. );
	if( v >= 1.0 )
		return vec2( 1., 1. );
	float vuf;
	float gf = modf( v * 256., vuf );
	return vec2( vuf * Inv255, gf );
}
float unpackRGBAToDepth( const in vec4 v ) {
	return dot( v, UnpackFactors4 );
}
float unpackRGBToDepth( const in vec3 v ) {
	return dot( v, UnpackFactors3 );
}
float unpackRGToDepth( const in vec2 v ) {
	return v.r * UnpackFactors2.r + v.g * UnpackFactors2.g;
}
vec4 pack2HalfToRGBA( const in vec2 v ) {
	vec4 r = vec4( v.x, fract( v.x * 255.0 ), v.y, fract( v.y * 255.0 ) );
	return vec4( r.x - r.y / 255.0, r.y, r.z - r.w / 255.0, r.w );
}
vec2 unpackRGBATo2Half( const in vec4 v ) {
	return vec2( v.x + ( v.y / 255.0 ), v.z + ( v.w / 255.0 ) );
}
float viewZToOrthographicDepth( const in float viewZ, const in float near, const in float far ) {
	return ( viewZ + near ) / ( near - far );
}
float orthographicDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return depth * ( near - far ) - near;
}
float viewZToPerspectiveDepth( const in float viewZ, const in float near, const in float far ) {
	return ( ( near + viewZ ) * far ) / ( ( far - near ) * viewZ );
}
float perspectiveDepthToViewZ( const in float depth, const in float near, const in float far ) {
	return ( near * far ) / ( ( far - near ) * depth - far );
}`,N1=`#ifdef PREMULTIPLIED_ALPHA
	gl_FragColor.rgb *= gl_FragColor.a;
#endif`,L1=`vec4 mvPosition = vec4( transformed, 1.0 );
#ifdef USE_BATCHING
	mvPosition = batchingMatrix * mvPosition;
#endif
#ifdef USE_INSTANCING
	mvPosition = instanceMatrix * mvPosition;
#endif
mvPosition = modelViewMatrix * mvPosition;
gl_Position = projectionMatrix * mvPosition;`,O1=`#ifdef DITHERING
	gl_FragColor.rgb = dithering( gl_FragColor.rgb );
#endif`,P1=`#ifdef DITHERING
	vec3 dithering( vec3 color ) {
		float grid_position = rand( gl_FragCoord.xy );
		vec3 dither_shift_RGB = vec3( 0.25 / 255.0, -0.25 / 255.0, 0.25 / 255.0 );
		dither_shift_RGB = mix( 2.0 * dither_shift_RGB, -2.0 * dither_shift_RGB, grid_position );
		return color + dither_shift_RGB;
	}
#endif`,I1=`float roughnessFactor = roughness;
#ifdef USE_ROUGHNESSMAP
	vec4 texelRoughness = texture2D( roughnessMap, vRoughnessMapUv );
	roughnessFactor *= texelRoughness.g;
#endif`,B1=`#ifdef USE_ROUGHNESSMAP
	uniform sampler2D roughnessMap;
#endif`,F1=`#if NUM_SPOT_LIGHT_COORDS > 0
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#if NUM_SPOT_LIGHT_MAPS > 0
	uniform sampler2D spotLightMap[ NUM_SPOT_LIGHT_MAPS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#else
			uniform sampler2D directionalShadowMap[ NUM_DIR_LIGHT_SHADOWS ];
		#endif
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform sampler2DShadow spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#else
			uniform sampler2D spotShadowMap[ NUM_SPOT_LIGHT_SHADOWS ];
		#endif
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#if defined( SHADOWMAP_TYPE_PCF )
			uniform samplerCubeShadow pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#elif defined( SHADOWMAP_TYPE_BASIC )
			uniform samplerCube pointShadowMap[ NUM_POINT_LIGHT_SHADOWS ];
		#endif
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float interleavedGradientNoise( vec2 position ) {
			return fract( 52.9829189 * fract( dot( position, vec2( 0.06711056, 0.00583715 ) ) ) );
		}
		vec2 vogelDiskSample( int sampleIndex, int samplesCount, float phi ) {
			const float goldenAngle = 2.399963229728653;
			float r = sqrt( ( float( sampleIndex ) + 0.5 ) / float( samplesCount ) );
			float theta = float( sampleIndex ) * goldenAngle + phi;
			return vec2( cos( theta ), sin( theta ) ) * r;
		}
	#endif
	#if defined( SHADOWMAP_TYPE_PCF )
		float getShadow( sampler2DShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			shadowCoord.z += shadowBias;
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 texelSize = vec2( 1.0 ) / shadowMapSize;
				float radius = shadowRadius * texelSize.x;
				float phi = interleavedGradientNoise( gl_FragCoord.xy ) * 6.28318530718;
				shadow = (
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 0, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 1, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 2, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 3, 5, phi ) * radius, shadowCoord.z ) ) +
					texture( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( 4, 5, phi ) * radius, shadowCoord.z ) )
				) * 0.2;
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#elif defined( SHADOWMAP_TYPE_VSM )
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			shadowCoord.z += shadowBias;
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				vec2 distribution = texture2D( shadowMap, shadowCoord.xy ).rg;
				float mean = distribution.x;
				float variance = distribution.y * distribution.y;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					float hard_shadow = step( mean, shadowCoord.z );
				#else
					float hard_shadow = step( shadowCoord.z, mean );
				#endif
				if ( hard_shadow == 1.0 ) {
					shadow = 1.0;
				} else {
					variance = max( variance, 0.0000001 );
					float d = shadowCoord.z - mean;
					float p_max = variance / ( variance + d * d );
					p_max = clamp( ( p_max - 0.3 ) / 0.65, 0.0, 1.0 );
					shadow = max( hard_shadow, p_max );
				}
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#else
		float getShadow( sampler2D shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord ) {
			float shadow = 1.0;
			shadowCoord.xyz /= shadowCoord.w;
			shadowCoord.z += shadowBias;
			bool inFrustum = shadowCoord.x >= 0.0 && shadowCoord.x <= 1.0 && shadowCoord.y >= 0.0 && shadowCoord.y <= 1.0;
			bool frustumTest = inFrustum && shadowCoord.z <= 1.0;
			if ( frustumTest ) {
				float depth = texture2D( shadowMap, shadowCoord.xy ).r;
				#ifdef USE_REVERSED_DEPTH_BUFFER
					shadow = step( depth, shadowCoord.z );
				#else
					shadow = step( shadowCoord.z, depth );
				#endif
			}
			return mix( 1.0, shadow, shadowIntensity );
		}
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
	#if defined( SHADOWMAP_TYPE_PCF )
	float getPointShadow( samplerCubeShadow shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			float texelSize = shadowRadius / shadowMapSize.x;
			vec3 absDir = abs( bd3D );
			vec3 tangent = absDir.x > absDir.z ? vec3( 0.0, 1.0, 0.0 ) : vec3( 1.0, 0.0, 0.0 );
			tangent = normalize( cross( bd3D, tangent ) );
			vec3 bitangent = cross( bd3D, tangent );
			float phi = interleavedGradientNoise( gl_FragCoord.xy ) * 6.28318530718;
			shadow = (
				texture( shadowMap, vec4( bd3D + ( tangent * vogelDiskSample( 0, 5, phi ).x + bitangent * vogelDiskSample( 0, 5, phi ).y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * vogelDiskSample( 1, 5, phi ).x + bitangent * vogelDiskSample( 1, 5, phi ).y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * vogelDiskSample( 2, 5, phi ).x + bitangent * vogelDiskSample( 2, 5, phi ).y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * vogelDiskSample( 3, 5, phi ).x + bitangent * vogelDiskSample( 3, 5, phi ).y ) * texelSize, dp ) ) +
				texture( shadowMap, vec4( bd3D + ( tangent * vogelDiskSample( 4, 5, phi ).x + bitangent * vogelDiskSample( 4, 5, phi ).y ) * texelSize, dp ) )
			) * 0.2;
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#elif defined( SHADOWMAP_TYPE_BASIC )
	float getPointShadow( samplerCube shadowMap, vec2 shadowMapSize, float shadowIntensity, float shadowBias, float shadowRadius, vec4 shadowCoord, float shadowCameraNear, float shadowCameraFar ) {
		float shadow = 1.0;
		vec3 lightToPosition = shadowCoord.xyz;
		vec3 bd3D = normalize( lightToPosition );
		vec3 absVec = abs( lightToPosition );
		float viewSpaceZ = max( max( absVec.x, absVec.y ), absVec.z );
		if ( viewSpaceZ - shadowCameraFar <= 0.0 && viewSpaceZ - shadowCameraNear >= 0.0 ) {
			float dp = ( shadowCameraFar * ( viewSpaceZ - shadowCameraNear ) ) / ( viewSpaceZ * ( shadowCameraFar - shadowCameraNear ) );
			dp += shadowBias;
			float depth = textureCube( shadowMap, bd3D ).r;
			#ifdef USE_REVERSED_DEPTH_BUFFER
				shadow = step( depth, dp );
			#else
				shadow = step( dp, depth );
			#endif
		}
		return mix( 1.0, shadow, shadowIntensity );
	}
	#endif
	#endif
#endif`,H1=`#if NUM_SPOT_LIGHT_COORDS > 0
	uniform mat4 spotLightMatrix[ NUM_SPOT_LIGHT_COORDS ];
	varying vec4 vSpotLightCoord[ NUM_SPOT_LIGHT_COORDS ];
#endif
#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
		uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
		varying vec4 vDirectionalShadowCoord[ NUM_DIR_LIGHT_SHADOWS ];
		struct DirectionalLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform DirectionalLightShadow directionalLightShadows[ NUM_DIR_LIGHT_SHADOWS ];
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
		struct SpotLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
		};
		uniform SpotLightShadow spotLightShadows[ NUM_SPOT_LIGHT_SHADOWS ];
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		uniform mat4 pointShadowMatrix[ NUM_POINT_LIGHT_SHADOWS ];
		varying vec4 vPointShadowCoord[ NUM_POINT_LIGHT_SHADOWS ];
		struct PointLightShadow {
			float shadowIntensity;
			float shadowBias;
			float shadowNormalBias;
			float shadowRadius;
			vec2 shadowMapSize;
			float shadowCameraNear;
			float shadowCameraFar;
		};
		uniform PointLightShadow pointLightShadows[ NUM_POINT_LIGHT_SHADOWS ];
	#endif
#endif`,z1=`#if ( defined( USE_SHADOWMAP ) && ( NUM_DIR_LIGHT_SHADOWS > 0 || NUM_POINT_LIGHT_SHADOWS > 0 ) ) || ( NUM_SPOT_LIGHT_COORDS > 0 )
	vec3 shadowWorldNormal = inverseTransformDirection( transformedNormal, viewMatrix );
	vec4 shadowWorldPosition;
#endif
#if defined( USE_SHADOWMAP )
	#if NUM_DIR_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 );
			vDirectionalShadowCoord[ i ] = directionalShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0
		#pragma unroll_loop_start
		for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
			shadowWorldPosition = worldPosition + vec4( shadowWorldNormal * pointLightShadows[ i ].shadowNormalBias, 0 );
			vPointShadowCoord[ i ] = pointShadowMatrix[ i ] * shadowWorldPosition;
		}
		#pragma unroll_loop_end
	#endif
#endif
#if NUM_SPOT_LIGHT_COORDS > 0
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_COORDS; i ++ ) {
		shadowWorldPosition = worldPosition;
		#if ( defined( USE_SHADOWMAP ) && UNROLLED_LOOP_INDEX < NUM_SPOT_LIGHT_SHADOWS )
			shadowWorldPosition.xyz += shadowWorldNormal * spotLightShadows[ i ].shadowNormalBias;
		#endif
		vSpotLightCoord[ i ] = spotLightMatrix[ i ] * shadowWorldPosition;
	}
	#pragma unroll_loop_end
#endif`,G1=`float getShadowMask() {
	float shadow = 1.0;
	#ifdef USE_SHADOWMAP
	#if NUM_DIR_LIGHT_SHADOWS > 0
	DirectionalLightShadow directionalLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_DIR_LIGHT_SHADOWS; i ++ ) {
		directionalLight = directionalLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( directionalShadowMap[ i ], directionalLight.shadowMapSize, directionalLight.shadowIntensity, directionalLight.shadowBias, directionalLight.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_SPOT_LIGHT_SHADOWS > 0
	SpotLightShadow spotLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_SPOT_LIGHT_SHADOWS; i ++ ) {
		spotLight = spotLightShadows[ i ];
		shadow *= receiveShadow ? getShadow( spotShadowMap[ i ], spotLight.shadowMapSize, spotLight.shadowIntensity, spotLight.shadowBias, spotLight.shadowRadius, vSpotLightCoord[ i ] ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#if NUM_POINT_LIGHT_SHADOWS > 0 && ( defined( SHADOWMAP_TYPE_PCF ) || defined( SHADOWMAP_TYPE_BASIC ) )
	PointLightShadow pointLight;
	#pragma unroll_loop_start
	for ( int i = 0; i < NUM_POINT_LIGHT_SHADOWS; i ++ ) {
		pointLight = pointLightShadows[ i ];
		shadow *= receiveShadow ? getPointShadow( pointShadowMap[ i ], pointLight.shadowMapSize, pointLight.shadowIntensity, pointLight.shadowBias, pointLight.shadowRadius, vPointShadowCoord[ i ], pointLight.shadowCameraNear, pointLight.shadowCameraFar ) : 1.0;
	}
	#pragma unroll_loop_end
	#endif
	#endif
	return shadow;
}`,V1=`#ifdef USE_SKINNING
	mat4 boneMatX = getBoneMatrix( skinIndex.x );
	mat4 boneMatY = getBoneMatrix( skinIndex.y );
	mat4 boneMatZ = getBoneMatrix( skinIndex.z );
	mat4 boneMatW = getBoneMatrix( skinIndex.w );
#endif`,X1=`#ifdef USE_SKINNING
	uniform mat4 bindMatrix;
	uniform mat4 bindMatrixInverse;
	uniform highp sampler2D boneTexture;
	mat4 getBoneMatrix( const in float i ) {
		int size = textureSize( boneTexture, 0 ).x;
		int j = int( i ) * 4;
		int x = j % size;
		int y = j / size;
		vec4 v1 = texelFetch( boneTexture, ivec2( x, y ), 0 );
		vec4 v2 = texelFetch( boneTexture, ivec2( x + 1, y ), 0 );
		vec4 v3 = texelFetch( boneTexture, ivec2( x + 2, y ), 0 );
		vec4 v4 = texelFetch( boneTexture, ivec2( x + 3, y ), 0 );
		return mat4( v1, v2, v3, v4 );
	}
#endif`,W1=`#ifdef USE_SKINNING
	vec4 skinVertex = bindMatrix * vec4( transformed, 1.0 );
	vec4 skinned = vec4( 0.0 );
	skinned += boneMatX * skinVertex * skinWeight.x;
	skinned += boneMatY * skinVertex * skinWeight.y;
	skinned += boneMatZ * skinVertex * skinWeight.z;
	skinned += boneMatW * skinVertex * skinWeight.w;
	transformed = ( bindMatrixInverse * skinned ).xyz;
#endif`,k1=`#ifdef USE_SKINNING
	mat4 skinMatrix = mat4( 0.0 );
	skinMatrix += skinWeight.x * boneMatX;
	skinMatrix += skinWeight.y * boneMatY;
	skinMatrix += skinWeight.z * boneMatZ;
	skinMatrix += skinWeight.w * boneMatW;
	skinMatrix = bindMatrixInverse * skinMatrix * bindMatrix;
	objectNormal = vec4( skinMatrix * vec4( objectNormal, 0.0 ) ).xyz;
	#ifdef USE_TANGENT
		objectTangent = vec4( skinMatrix * vec4( objectTangent, 0.0 ) ).xyz;
	#endif
#endif`,j1=`float specularStrength;
#ifdef USE_SPECULARMAP
	vec4 texelSpecular = texture2D( specularMap, vSpecularMapUv );
	specularStrength = texelSpecular.r;
#else
	specularStrength = 1.0;
#endif`,Y1=`#ifdef USE_SPECULARMAP
	uniform sampler2D specularMap;
#endif`,q1=`#if defined( TONE_MAPPING )
	gl_FragColor.rgb = toneMapping( gl_FragColor.rgb );
#endif`,Z1=`#ifndef saturate
#define saturate( a ) clamp( a, 0.0, 1.0 )
#endif
uniform float toneMappingExposure;
vec3 LinearToneMapping( vec3 color ) {
	return saturate( toneMappingExposure * color );
}
vec3 ReinhardToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	return saturate( color / ( vec3( 1.0 ) + color ) );
}
vec3 CineonToneMapping( vec3 color ) {
	color *= toneMappingExposure;
	color = max( vec3( 0.0 ), color - 0.004 );
	return pow( ( color * ( 6.2 * color + 0.5 ) ) / ( color * ( 6.2 * color + 1.7 ) + 0.06 ), vec3( 2.2 ) );
}
vec3 RRTAndODTFit( vec3 v ) {
	vec3 a = v * ( v + 0.0245786 ) - 0.000090537;
	vec3 b = v * ( 0.983729 * v + 0.4329510 ) + 0.238081;
	return a / b;
}
vec3 ACESFilmicToneMapping( vec3 color ) {
	const mat3 ACESInputMat = mat3(
		vec3( 0.59719, 0.07600, 0.02840 ),		vec3( 0.35458, 0.90834, 0.13383 ),
		vec3( 0.04823, 0.01566, 0.83777 )
	);
	const mat3 ACESOutputMat = mat3(
		vec3(  1.60475, -0.10208, -0.00327 ),		vec3( -0.53108,  1.10813, -0.07276 ),
		vec3( -0.07367, -0.00605,  1.07602 )
	);
	color *= toneMappingExposure / 0.6;
	color = ACESInputMat * color;
	color = RRTAndODTFit( color );
	color = ACESOutputMat * color;
	return saturate( color );
}
const mat3 LINEAR_REC2020_TO_LINEAR_SRGB = mat3(
	vec3( 1.6605, - 0.1246, - 0.0182 ),
	vec3( - 0.5876, 1.1329, - 0.1006 ),
	vec3( - 0.0728, - 0.0083, 1.1187 )
);
const mat3 LINEAR_SRGB_TO_LINEAR_REC2020 = mat3(
	vec3( 0.6274, 0.0691, 0.0164 ),
	vec3( 0.3293, 0.9195, 0.0880 ),
	vec3( 0.0433, 0.0113, 0.8956 )
);
vec3 agxDefaultContrastApprox( vec3 x ) {
	vec3 x2 = x * x;
	vec3 x4 = x2 * x2;
	return + 15.5 * x4 * x2
		- 40.14 * x4 * x
		+ 31.96 * x4
		- 6.868 * x2 * x
		+ 0.4298 * x2
		+ 0.1191 * x
		- 0.00232;
}
vec3 AgXToneMapping( vec3 color ) {
	const mat3 AgXInsetMatrix = mat3(
		vec3( 0.856627153315983, 0.137318972929847, 0.11189821299995 ),
		vec3( 0.0951212405381588, 0.761241990602591, 0.0767994186031903 ),
		vec3( 0.0482516061458583, 0.101439036467562, 0.811302368396859 )
	);
	const mat3 AgXOutsetMatrix = mat3(
		vec3( 1.1271005818144368, - 0.1413297634984383, - 0.14132976349843826 ),
		vec3( - 0.11060664309660323, 1.157823702216272, - 0.11060664309660294 ),
		vec3( - 0.016493938717834573, - 0.016493938717834257, 1.2519364065950405 )
	);
	const float AgxMinEv = - 12.47393;	const float AgxMaxEv = 4.026069;
	color *= toneMappingExposure;
	color = LINEAR_SRGB_TO_LINEAR_REC2020 * color;
	color = AgXInsetMatrix * color;
	color = max( color, 1e-10 );	color = log2( color );
	color = ( color - AgxMinEv ) / ( AgxMaxEv - AgxMinEv );
	color = clamp( color, 0.0, 1.0 );
	color = agxDefaultContrastApprox( color );
	color = AgXOutsetMatrix * color;
	color = pow( max( vec3( 0.0 ), color ), vec3( 2.2 ) );
	color = LINEAR_REC2020_TO_LINEAR_SRGB * color;
	color = clamp( color, 0.0, 1.0 );
	return color;
}
vec3 NeutralToneMapping( vec3 color ) {
	const float StartCompression = 0.8 - 0.04;
	const float Desaturation = 0.15;
	color *= toneMappingExposure;
	float x = min( color.r, min( color.g, color.b ) );
	float offset = x < 0.08 ? x - 6.25 * x * x : 0.04;
	color -= offset;
	float peak = max( color.r, max( color.g, color.b ) );
	if ( peak < StartCompression ) return color;
	float d = 1. - StartCompression;
	float newPeak = 1. - d * d / ( peak + d - StartCompression );
	color *= newPeak / peak;
	float g = 1. - 1. / ( Desaturation * ( peak - newPeak ) + 1. );
	return mix( color, vec3( newPeak ), g );
}
vec3 CustomToneMapping( vec3 color ) { return color; }`,K1=`#ifdef USE_TRANSMISSION
	material.transmission = transmission;
	material.transmissionAlpha = 1.0;
	material.thickness = thickness;
	material.attenuationDistance = attenuationDistance;
	material.attenuationColor = attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		material.transmission *= texture2D( transmissionMap, vTransmissionMapUv ).r;
	#endif
	#ifdef USE_THICKNESSMAP
		material.thickness *= texture2D( thicknessMap, vThicknessMapUv ).g;
	#endif
	vec3 pos = vWorldPosition;
	vec3 v = normalize( cameraPosition - pos );
	vec3 n = inverseTransformDirection( normal, viewMatrix );
	vec4 transmitted = getIBLVolumeRefraction(
		n, v, material.roughness, material.diffuseContribution, material.specularColorBlended, material.specularF90,
		pos, modelMatrix, viewMatrix, projectionMatrix, material.dispersion, material.ior, material.thickness,
		material.attenuationColor, material.attenuationDistance );
	material.transmissionAlpha = mix( material.transmissionAlpha, transmitted.a, material.transmission );
	totalDiffuse = mix( totalDiffuse, transmitted.rgb, material.transmission );
#endif`,Q1=`#ifdef USE_TRANSMISSION
	uniform float transmission;
	uniform float thickness;
	uniform float attenuationDistance;
	uniform vec3 attenuationColor;
	#ifdef USE_TRANSMISSIONMAP
		uniform sampler2D transmissionMap;
	#endif
	#ifdef USE_THICKNESSMAP
		uniform sampler2D thicknessMap;
	#endif
	uniform vec2 transmissionSamplerSize;
	uniform sampler2D transmissionSamplerMap;
	uniform mat4 modelMatrix;
	uniform mat4 projectionMatrix;
	varying vec3 vWorldPosition;
	float w0( float a ) {
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - a + 3.0 ) - 3.0 ) + 1.0 );
	}
	float w1( float a ) {
		return ( 1.0 / 6.0 ) * ( a *  a * ( 3.0 * a - 6.0 ) + 4.0 );
	}
	float w2( float a ){
		return ( 1.0 / 6.0 ) * ( a * ( a * ( - 3.0 * a + 3.0 ) + 3.0 ) + 1.0 );
	}
	float w3( float a ) {
		return ( 1.0 / 6.0 ) * ( a * a * a );
	}
	float g0( float a ) {
		return w0( a ) + w1( a );
	}
	float g1( float a ) {
		return w2( a ) + w3( a );
	}
	float h0( float a ) {
		return - 1.0 + w1( a ) / ( w0( a ) + w1( a ) );
	}
	float h1( float a ) {
		return 1.0 + w3( a ) / ( w2( a ) + w3( a ) );
	}
	vec4 bicubic( sampler2D tex, vec2 uv, vec4 texelSize, float lod ) {
		uv = uv * texelSize.zw + 0.5;
		vec2 iuv = floor( uv );
		vec2 fuv = fract( uv );
		float g0x = g0( fuv.x );
		float g1x = g1( fuv.x );
		float h0x = h0( fuv.x );
		float h1x = h1( fuv.x );
		float h0y = h0( fuv.y );
		float h1y = h1( fuv.y );
		vec2 p0 = ( vec2( iuv.x + h0x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p1 = ( vec2( iuv.x + h1x, iuv.y + h0y ) - 0.5 ) * texelSize.xy;
		vec2 p2 = ( vec2( iuv.x + h0x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		vec2 p3 = ( vec2( iuv.x + h1x, iuv.y + h1y ) - 0.5 ) * texelSize.xy;
		return g0( fuv.y ) * ( g0x * textureLod( tex, p0, lod ) + g1x * textureLod( tex, p1, lod ) ) +
			g1( fuv.y ) * ( g0x * textureLod( tex, p2, lod ) + g1x * textureLod( tex, p3, lod ) );
	}
	vec4 textureBicubic( sampler2D sampler, vec2 uv, float lod ) {
		vec2 fLodSize = vec2( textureSize( sampler, int( lod ) ) );
		vec2 cLodSize = vec2( textureSize( sampler, int( lod + 1.0 ) ) );
		vec2 fLodSizeInv = 1.0 / fLodSize;
		vec2 cLodSizeInv = 1.0 / cLodSize;
		vec4 fSample = bicubic( sampler, uv, vec4( fLodSizeInv, fLodSize ), floor( lod ) );
		vec4 cSample = bicubic( sampler, uv, vec4( cLodSizeInv, cLodSize ), ceil( lod ) );
		return mix( fSample, cSample, fract( lod ) );
	}
	vec3 getVolumeTransmissionRay( const in vec3 n, const in vec3 v, const in float thickness, const in float ior, const in mat4 modelMatrix ) {
		vec3 refractionVector = refract( - v, normalize( n ), 1.0 / ior );
		vec3 modelScale;
		modelScale.x = length( vec3( modelMatrix[ 0 ].xyz ) );
		modelScale.y = length( vec3( modelMatrix[ 1 ].xyz ) );
		modelScale.z = length( vec3( modelMatrix[ 2 ].xyz ) );
		return normalize( refractionVector ) * thickness * modelScale;
	}
	float applyIorToRoughness( const in float roughness, const in float ior ) {
		return roughness * clamp( ior * 2.0 - 2.0, 0.0, 1.0 );
	}
	vec4 getTransmissionSample( const in vec2 fragCoord, const in float roughness, const in float ior ) {
		float lod = log2( transmissionSamplerSize.x ) * applyIorToRoughness( roughness, ior );
		return textureBicubic( transmissionSamplerMap, fragCoord.xy, lod );
	}
	vec3 volumeAttenuation( const in float transmissionDistance, const in vec3 attenuationColor, const in float attenuationDistance ) {
		if ( isinf( attenuationDistance ) ) {
			return vec3( 1.0 );
		} else {
			vec3 attenuationCoefficient = -log( attenuationColor ) / attenuationDistance;
			vec3 transmittance = exp( - attenuationCoefficient * transmissionDistance );			return transmittance;
		}
	}
	vec4 getIBLVolumeRefraction( const in vec3 n, const in vec3 v, const in float roughness, const in vec3 diffuseColor,
		const in vec3 specularColor, const in float specularF90, const in vec3 position, const in mat4 modelMatrix,
		const in mat4 viewMatrix, const in mat4 projMatrix, const in float dispersion, const in float ior, const in float thickness,
		const in vec3 attenuationColor, const in float attenuationDistance ) {
		vec4 transmittedLight;
		vec3 transmittance;
		#ifdef USE_DISPERSION
			float halfSpread = ( ior - 1.0 ) * 0.025 * dispersion;
			vec3 iors = vec3( ior - halfSpread, ior, ior + halfSpread );
			for ( int i = 0; i < 3; i ++ ) {
				vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, iors[ i ], modelMatrix );
				vec3 refractedRayExit = position + transmissionRay;
				vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
				vec2 refractionCoords = ndcPos.xy / ndcPos.w;
				refractionCoords += 1.0;
				refractionCoords /= 2.0;
				vec4 transmissionSample = getTransmissionSample( refractionCoords, roughness, iors[ i ] );
				transmittedLight[ i ] = transmissionSample[ i ];
				transmittedLight.a += transmissionSample.a;
				transmittance[ i ] = diffuseColor[ i ] * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance )[ i ];
			}
			transmittedLight.a /= 3.0;
		#else
			vec3 transmissionRay = getVolumeTransmissionRay( n, v, thickness, ior, modelMatrix );
			vec3 refractedRayExit = position + transmissionRay;
			vec4 ndcPos = projMatrix * viewMatrix * vec4( refractedRayExit, 1.0 );
			vec2 refractionCoords = ndcPos.xy / ndcPos.w;
			refractionCoords += 1.0;
			refractionCoords /= 2.0;
			transmittedLight = getTransmissionSample( refractionCoords, roughness, ior );
			transmittance = diffuseColor * volumeAttenuation( length( transmissionRay ), attenuationColor, attenuationDistance );
		#endif
		vec3 attenuatedColor = transmittance * transmittedLight.rgb;
		vec3 F = EnvironmentBRDF( n, v, specularColor, specularF90, roughness );
		float transmittanceFactor = ( transmittance.r + transmittance.g + transmittance.b ) / 3.0;
		return vec4( ( 1.0 - F ) * attenuatedColor, 1.0 - ( 1.0 - transmittedLight.a ) * transmittanceFactor );
	}
#endif`,J1=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_SPECULARMAP
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,$1=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	varying vec2 vUv;
#endif
#ifdef USE_MAP
	uniform mat3 mapTransform;
	varying vec2 vMapUv;
#endif
#ifdef USE_ALPHAMAP
	uniform mat3 alphaMapTransform;
	varying vec2 vAlphaMapUv;
#endif
#ifdef USE_LIGHTMAP
	uniform mat3 lightMapTransform;
	varying vec2 vLightMapUv;
#endif
#ifdef USE_AOMAP
	uniform mat3 aoMapTransform;
	varying vec2 vAoMapUv;
#endif
#ifdef USE_BUMPMAP
	uniform mat3 bumpMapTransform;
	varying vec2 vBumpMapUv;
#endif
#ifdef USE_NORMALMAP
	uniform mat3 normalMapTransform;
	varying vec2 vNormalMapUv;
#endif
#ifdef USE_DISPLACEMENTMAP
	uniform mat3 displacementMapTransform;
	varying vec2 vDisplacementMapUv;
#endif
#ifdef USE_EMISSIVEMAP
	uniform mat3 emissiveMapTransform;
	varying vec2 vEmissiveMapUv;
#endif
#ifdef USE_METALNESSMAP
	uniform mat3 metalnessMapTransform;
	varying vec2 vMetalnessMapUv;
#endif
#ifdef USE_ROUGHNESSMAP
	uniform mat3 roughnessMapTransform;
	varying vec2 vRoughnessMapUv;
#endif
#ifdef USE_ANISOTROPYMAP
	uniform mat3 anisotropyMapTransform;
	varying vec2 vAnisotropyMapUv;
#endif
#ifdef USE_CLEARCOATMAP
	uniform mat3 clearcoatMapTransform;
	varying vec2 vClearcoatMapUv;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	uniform mat3 clearcoatNormalMapTransform;
	varying vec2 vClearcoatNormalMapUv;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	uniform mat3 clearcoatRoughnessMapTransform;
	varying vec2 vClearcoatRoughnessMapUv;
#endif
#ifdef USE_SHEEN_COLORMAP
	uniform mat3 sheenColorMapTransform;
	varying vec2 vSheenColorMapUv;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	uniform mat3 sheenRoughnessMapTransform;
	varying vec2 vSheenRoughnessMapUv;
#endif
#ifdef USE_IRIDESCENCEMAP
	uniform mat3 iridescenceMapTransform;
	varying vec2 vIridescenceMapUv;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	uniform mat3 iridescenceThicknessMapTransform;
	varying vec2 vIridescenceThicknessMapUv;
#endif
#ifdef USE_SPECULARMAP
	uniform mat3 specularMapTransform;
	varying vec2 vSpecularMapUv;
#endif
#ifdef USE_SPECULAR_COLORMAP
	uniform mat3 specularColorMapTransform;
	varying vec2 vSpecularColorMapUv;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	uniform mat3 specularIntensityMapTransform;
	varying vec2 vSpecularIntensityMapUv;
#endif
#ifdef USE_TRANSMISSIONMAP
	uniform mat3 transmissionMapTransform;
	varying vec2 vTransmissionMapUv;
#endif
#ifdef USE_THICKNESSMAP
	uniform mat3 thicknessMapTransform;
	varying vec2 vThicknessMapUv;
#endif`,eb=`#if defined( USE_UV ) || defined( USE_ANISOTROPY )
	vUv = vec3( uv, 1 ).xy;
#endif
#ifdef USE_MAP
	vMapUv = ( mapTransform * vec3( MAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ALPHAMAP
	vAlphaMapUv = ( alphaMapTransform * vec3( ALPHAMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_LIGHTMAP
	vLightMapUv = ( lightMapTransform * vec3( LIGHTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_AOMAP
	vAoMapUv = ( aoMapTransform * vec3( AOMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_BUMPMAP
	vBumpMapUv = ( bumpMapTransform * vec3( BUMPMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_NORMALMAP
	vNormalMapUv = ( normalMapTransform * vec3( NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_DISPLACEMENTMAP
	vDisplacementMapUv = ( displacementMapTransform * vec3( DISPLACEMENTMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_EMISSIVEMAP
	vEmissiveMapUv = ( emissiveMapTransform * vec3( EMISSIVEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_METALNESSMAP
	vMetalnessMapUv = ( metalnessMapTransform * vec3( METALNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ROUGHNESSMAP
	vRoughnessMapUv = ( roughnessMapTransform * vec3( ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_ANISOTROPYMAP
	vAnisotropyMapUv = ( anisotropyMapTransform * vec3( ANISOTROPYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOATMAP
	vClearcoatMapUv = ( clearcoatMapTransform * vec3( CLEARCOATMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_NORMALMAP
	vClearcoatNormalMapUv = ( clearcoatNormalMapTransform * vec3( CLEARCOAT_NORMALMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_CLEARCOAT_ROUGHNESSMAP
	vClearcoatRoughnessMapUv = ( clearcoatRoughnessMapTransform * vec3( CLEARCOAT_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCEMAP
	vIridescenceMapUv = ( iridescenceMapTransform * vec3( IRIDESCENCEMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_IRIDESCENCE_THICKNESSMAP
	vIridescenceThicknessMapUv = ( iridescenceThicknessMapTransform * vec3( IRIDESCENCE_THICKNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_COLORMAP
	vSheenColorMapUv = ( sheenColorMapTransform * vec3( SHEEN_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SHEEN_ROUGHNESSMAP
	vSheenRoughnessMapUv = ( sheenRoughnessMapTransform * vec3( SHEEN_ROUGHNESSMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULARMAP
	vSpecularMapUv = ( specularMapTransform * vec3( SPECULARMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_COLORMAP
	vSpecularColorMapUv = ( specularColorMapTransform * vec3( SPECULAR_COLORMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_SPECULAR_INTENSITYMAP
	vSpecularIntensityMapUv = ( specularIntensityMapTransform * vec3( SPECULAR_INTENSITYMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_TRANSMISSIONMAP
	vTransmissionMapUv = ( transmissionMapTransform * vec3( TRANSMISSIONMAP_UV, 1 ) ).xy;
#endif
#ifdef USE_THICKNESSMAP
	vThicknessMapUv = ( thicknessMapTransform * vec3( THICKNESSMAP_UV, 1 ) ).xy;
#endif`,tb=`#if defined( USE_ENVMAP ) || defined( DISTANCE ) || defined ( USE_SHADOWMAP ) || defined ( USE_TRANSMISSION ) || NUM_SPOT_LIGHT_COORDS > 0
	vec4 worldPosition = vec4( transformed, 1.0 );
	#ifdef USE_BATCHING
		worldPosition = batchingMatrix * worldPosition;
	#endif
	#ifdef USE_INSTANCING
		worldPosition = instanceMatrix * worldPosition;
	#endif
	worldPosition = modelMatrix * worldPosition;
#endif`;const nb=`varying vec2 vUv;
uniform mat3 uvTransform;
void main() {
	vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	gl_Position = vec4( position.xy, 1.0, 1.0 );
}`,ib=`uniform sampler2D t2D;
uniform float backgroundIntensity;
varying vec2 vUv;
void main() {
	vec4 texColor = texture2D( t2D, vUv );
	#ifdef DECODE_VIDEO_TEXTURE
		texColor = vec4( mix( pow( texColor.rgb * 0.9478672986 + vec3( 0.0521327014 ), vec3( 2.4 ) ), texColor.rgb * 0.0773993808, vec3( lessThanEqual( texColor.rgb, vec3( 0.04045 ) ) ) ), texColor.w );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,ab=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,rb=`#ifdef ENVMAP_TYPE_CUBE
	uniform samplerCube envMap;
#elif defined( ENVMAP_TYPE_CUBE_UV )
	uniform sampler2D envMap;
#endif
uniform float flipEnvMap;
uniform float backgroundBlurriness;
uniform float backgroundIntensity;
uniform mat3 backgroundRotation;
varying vec3 vWorldDirection;
#include <cube_uv_reflection_fragment>
void main() {
	#ifdef ENVMAP_TYPE_CUBE
		vec4 texColor = textureCube( envMap, backgroundRotation * vec3( flipEnvMap * vWorldDirection.x, vWorldDirection.yz ) );
	#elif defined( ENVMAP_TYPE_CUBE_UV )
		vec4 texColor = textureCubeUV( envMap, backgroundRotation * vWorldDirection, backgroundBlurriness );
	#else
		vec4 texColor = vec4( 0.0, 0.0, 0.0, 1.0 );
	#endif
	texColor.rgb *= backgroundIntensity;
	gl_FragColor = texColor;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,sb=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
	gl_Position.z = gl_Position.w;
}`,ob=`uniform samplerCube tCube;
uniform float tFlip;
uniform float opacity;
varying vec3 vWorldDirection;
void main() {
	vec4 texColor = textureCube( tCube, vec3( tFlip * vWorldDirection.x, vWorldDirection.yz ) );
	gl_FragColor = texColor;
	gl_FragColor.a *= opacity;
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,lb=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
varying vec2 vHighPrecisionZW;
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vHighPrecisionZW = gl_Position.zw;
}`,cb=`#if DEPTH_PACKING == 3200
	uniform float opacity;
#endif
#include <common>
#include <packing>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
varying vec2 vHighPrecisionZW;
void main() {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#if DEPTH_PACKING == 3200
		diffuseColor.a = opacity;
	#endif
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <logdepthbuf_fragment>
	#ifdef USE_REVERSED_DEPTH_BUFFER
		float fragCoordZ = vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ];
	#else
		float fragCoordZ = 0.5 * vHighPrecisionZW[ 0 ] / vHighPrecisionZW[ 1 ] + 0.5;
	#endif
	#if DEPTH_PACKING == 3200
		gl_FragColor = vec4( vec3( 1.0 - fragCoordZ ), opacity );
	#elif DEPTH_PACKING == 3201
		gl_FragColor = packDepthToRGBA( fragCoordZ );
	#elif DEPTH_PACKING == 3202
		gl_FragColor = vec4( packDepthToRGB( fragCoordZ ), 1.0 );
	#elif DEPTH_PACKING == 3203
		gl_FragColor = vec4( packDepthToRG( fragCoordZ ), 0.0, 1.0 );
	#endif
}`,ub=`#define DISTANCE
varying vec3 vWorldPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <skinbase_vertex>
	#include <morphinstance_vertex>
	#ifdef USE_DISPLACEMENTMAP
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <worldpos_vertex>
	#include <clipping_planes_vertex>
	vWorldPosition = worldPosition.xyz;
}`,fb=`#define DISTANCE
uniform vec3 referencePosition;
uniform float nearDistance;
uniform float farDistance;
varying vec3 vWorldPosition;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <clipping_planes_pars_fragment>
void main () {
	vec4 diffuseColor = vec4( 1.0 );
	#include <clipping_planes_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	float dist = length( vWorldPosition - referencePosition );
	dist = ( dist - nearDistance ) / ( farDistance - nearDistance );
	dist = saturate( dist );
	gl_FragColor = vec4( dist, 0.0, 0.0, 1.0 );
}`,db=`varying vec3 vWorldDirection;
#include <common>
void main() {
	vWorldDirection = transformDirection( position, modelMatrix );
	#include <begin_vertex>
	#include <project_vertex>
}`,hb=`uniform sampler2D tEquirect;
varying vec3 vWorldDirection;
#include <common>
void main() {
	vec3 direction = normalize( vWorldDirection );
	vec2 sampleUV = equirectUv( direction );
	gl_FragColor = texture2D( tEquirect, sampleUV );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
}`,pb=`uniform float scale;
attribute float lineDistance;
varying float vLineDistance;
#include <common>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	vLineDistance = scale * lineDistance;
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,mb=`uniform vec3 diffuse;
uniform float opacity;
uniform float dashSize;
uniform float totalSize;
varying float vLineDistance;
#include <common>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	if ( mod( vLineDistance, totalSize ) > dashSize ) {
		discard;
	}
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,vb=`#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#if defined ( USE_ENVMAP ) || defined ( USE_SKINNING )
		#include <beginnormal_vertex>
		#include <morphnormal_vertex>
		#include <skinbase_vertex>
		#include <skinnormal_vertex>
		#include <defaultnormal_vertex>
	#endif
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <fog_vertex>
}`,gb=`uniform vec3 diffuse;
uniform float opacity;
#ifndef FLAT_SHADED
	varying vec3 vNormal;
#endif
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	#ifdef USE_LIGHTMAP
		vec4 lightMapTexel = texture2D( lightMap, vLightMapUv );
		reflectedLight.indirectDiffuse += lightMapTexel.rgb * lightMapIntensity * RECIPROCAL_PI;
	#else
		reflectedLight.indirectDiffuse += vec3( 1.0 );
	#endif
	#include <aomap_fragment>
	reflectedLight.indirectDiffuse *= diffuseColor.rgb;
	vec3 outgoingLight = reflectedLight.indirectDiffuse;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,_b=`#define LAMBERT
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Eb=`#define LAMBERT
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_lambert_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_lambert_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Sb=`#define MATCAP
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <color_pars_vertex>
#include <displacementmap_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
	vViewPosition = - mvPosition.xyz;
}`,xb=`#define MATCAP
uniform vec3 diffuse;
uniform float opacity;
uniform sampler2D matcap;
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	vec3 viewDir = normalize( vViewPosition );
	vec3 x = normalize( vec3( viewDir.z, 0.0, - viewDir.x ) );
	vec3 y = cross( viewDir, x );
	vec2 uv = vec2( dot( x, normal ), dot( y, normal ) ) * 0.495 + 0.5;
	#ifdef USE_MATCAP
		vec4 matcapColor = texture2D( matcap, uv );
	#else
		vec4 matcapColor = vec4( vec3( mix( 0.2, 0.8, uv.y ) ), 1.0 );
	#endif
	vec3 outgoingLight = diffuseColor.rgb * matcapColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Tb=`#define NORMAL
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	vViewPosition = - mvPosition.xyz;
#endif
}`,Mb=`#define NORMAL
uniform float opacity;
#if defined( FLAT_SHADED ) || defined( USE_BUMPMAP ) || defined( USE_NORMALMAP_TANGENTSPACE )
	varying vec3 vViewPosition;
#endif
#include <uv_pars_fragment>
#include <normal_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( 0.0, 0.0, 0.0, opacity );
	#include <clipping_planes_fragment>
	#include <logdepthbuf_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	gl_FragColor = vec4( normalize( normal ) * 0.5 + 0.5, diffuseColor.a );
	#ifdef OPAQUE
		gl_FragColor.a = 1.0;
	#endif
}`,yb=`#define PHONG
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <envmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <envmap_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,bb=`#define PHONG
uniform vec3 diffuse;
uniform vec3 emissive;
uniform vec3 specular;
uniform float shininess;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_phong_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <specularmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <specularmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_phong_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + reflectedLight.directSpecular + reflectedLight.indirectSpecular + totalEmissiveRadiance;
	#include <envmap_fragment>
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Ab=`#define STANDARD
varying vec3 vViewPosition;
#ifdef USE_TRANSMISSION
	varying vec3 vWorldPosition;
#endif
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
#ifdef USE_TRANSMISSION
	vWorldPosition = worldPosition.xyz;
#endif
}`,Rb=`#define STANDARD
#ifdef PHYSICAL
	#define IOR
	#define USE_SPECULAR
#endif
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float roughness;
uniform float metalness;
uniform float opacity;
#ifdef IOR
	uniform float ior;
#endif
#ifdef USE_SPECULAR
	uniform float specularIntensity;
	uniform vec3 specularColor;
	#ifdef USE_SPECULAR_COLORMAP
		uniform sampler2D specularColorMap;
	#endif
	#ifdef USE_SPECULAR_INTENSITYMAP
		uniform sampler2D specularIntensityMap;
	#endif
#endif
#ifdef USE_CLEARCOAT
	uniform float clearcoat;
	uniform float clearcoatRoughness;
#endif
#ifdef USE_DISPERSION
	uniform float dispersion;
#endif
#ifdef USE_IRIDESCENCE
	uniform float iridescence;
	uniform float iridescenceIOR;
	uniform float iridescenceThicknessMinimum;
	uniform float iridescenceThicknessMaximum;
#endif
#ifdef USE_SHEEN
	uniform vec3 sheenColor;
	uniform float sheenRoughness;
	#ifdef USE_SHEEN_COLORMAP
		uniform sampler2D sheenColorMap;
	#endif
	#ifdef USE_SHEEN_ROUGHNESSMAP
		uniform sampler2D sheenRoughnessMap;
	#endif
#endif
#ifdef USE_ANISOTROPY
	uniform vec2 anisotropyVector;
	#ifdef USE_ANISOTROPYMAP
		uniform sampler2D anisotropyMap;
	#endif
#endif
varying vec3 vViewPosition;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <iridescence_fragment>
#include <cube_uv_reflection_fragment>
#include <envmap_common_pars_fragment>
#include <envmap_physical_pars_fragment>
#include <fog_pars_fragment>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_physical_pars_fragment>
#include <transmission_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <clearcoat_pars_fragment>
#include <iridescence_pars_fragment>
#include <roughnessmap_pars_fragment>
#include <metalnessmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <roughnessmap_fragment>
	#include <metalnessmap_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <clearcoat_normal_fragment_begin>
	#include <clearcoat_normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_physical_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 totalDiffuse = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse;
	vec3 totalSpecular = reflectedLight.directSpecular + reflectedLight.indirectSpecular;
	#include <transmission_fragment>
	vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
	#ifdef USE_SHEEN
 
		outgoingLight = outgoingLight + sheenSpecularDirect + sheenSpecularIndirect;
 
 	#endif
	#ifdef USE_CLEARCOAT
		float dotNVcc = saturate( dot( geometryClearcoatNormal, geometryViewDir ) );
		vec3 Fcc = F_Schlick( material.clearcoatF0, material.clearcoatF90, dotNVcc );
		outgoingLight = outgoingLight * ( 1.0 - material.clearcoat * Fcc ) + ( clearcoatSpecularDirect + clearcoatSpecularIndirect ) * material.clearcoat;
	#endif
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Cb=`#define TOON
varying vec3 vViewPosition;
#include <common>
#include <batching_pars_vertex>
#include <uv_pars_vertex>
#include <displacementmap_pars_vertex>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <normal_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <shadowmap_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <normal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <displacementmap_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	vViewPosition = - mvPosition.xyz;
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Ub=`#define TOON
uniform vec3 diffuse;
uniform vec3 emissive;
uniform float opacity;
#include <common>
#include <dithering_pars_fragment>
#include <color_pars_fragment>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <aomap_pars_fragment>
#include <lightmap_pars_fragment>
#include <emissivemap_pars_fragment>
#include <gradientmap_pars_fragment>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <normal_pars_fragment>
#include <lights_toon_pars_fragment>
#include <shadowmap_pars_fragment>
#include <bumpmap_pars_fragment>
#include <normalmap_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	ReflectedLight reflectedLight = ReflectedLight( vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ), vec3( 0.0 ) );
	vec3 totalEmissiveRadiance = emissive;
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <color_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	#include <normal_fragment_begin>
	#include <normal_fragment_maps>
	#include <emissivemap_fragment>
	#include <lights_toon_fragment>
	#include <lights_fragment_begin>
	#include <lights_fragment_maps>
	#include <lights_fragment_end>
	#include <aomap_fragment>
	vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
	#include <dithering_fragment>
}`,Db=`uniform float size;
uniform float scale;
#include <common>
#include <color_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
#ifdef USE_POINTS_UV
	varying vec2 vUv;
	uniform mat3 uvTransform;
#endif
void main() {
	#ifdef USE_POINTS_UV
		vUv = ( uvTransform * vec3( uv, 1 ) ).xy;
	#endif
	#include <color_vertex>
	#include <morphinstance_vertex>
	#include <morphcolor_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <project_vertex>
	gl_PointSize = size;
	#ifdef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) gl_PointSize *= ( scale / - mvPosition.z );
	#endif
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <worldpos_vertex>
	#include <fog_vertex>
}`,wb=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <color_pars_fragment>
#include <map_particle_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_particle_fragment>
	#include <color_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
	#include <premultiplied_alpha_fragment>
}`,Nb=`#include <common>
#include <batching_pars_vertex>
#include <fog_pars_vertex>
#include <morphtarget_pars_vertex>
#include <skinning_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <shadowmap_pars_vertex>
void main() {
	#include <batching_vertex>
	#include <beginnormal_vertex>
	#include <morphinstance_vertex>
	#include <morphnormal_vertex>
	#include <skinbase_vertex>
	#include <skinnormal_vertex>
	#include <defaultnormal_vertex>
	#include <begin_vertex>
	#include <morphtarget_vertex>
	#include <skinning_vertex>
	#include <project_vertex>
	#include <logdepthbuf_vertex>
	#include <worldpos_vertex>
	#include <shadowmap_vertex>
	#include <fog_vertex>
}`,Lb=`uniform vec3 color;
uniform float opacity;
#include <common>
#include <fog_pars_fragment>
#include <bsdfs>
#include <lights_pars_begin>
#include <logdepthbuf_pars_fragment>
#include <shadowmap_pars_fragment>
#include <shadowmask_pars_fragment>
void main() {
	#include <logdepthbuf_fragment>
	gl_FragColor = vec4( color, opacity * ( 1.0 - getShadowMask() ) );
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,Ob=`uniform float rotation;
uniform vec2 center;
#include <common>
#include <uv_pars_vertex>
#include <fog_pars_vertex>
#include <logdepthbuf_pars_vertex>
#include <clipping_planes_pars_vertex>
void main() {
	#include <uv_vertex>
	vec4 mvPosition = modelViewMatrix[ 3 ];
	vec2 scale = vec2( length( modelMatrix[ 0 ].xyz ), length( modelMatrix[ 1 ].xyz ) );
	#ifndef USE_SIZEATTENUATION
		bool isPerspective = isPerspectiveMatrix( projectionMatrix );
		if ( isPerspective ) scale *= - mvPosition.z;
	#endif
	vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale;
	vec2 rotatedPosition;
	rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
	rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
	mvPosition.xy += rotatedPosition;
	gl_Position = projectionMatrix * mvPosition;
	#include <logdepthbuf_vertex>
	#include <clipping_planes_vertex>
	#include <fog_vertex>
}`,Pb=`uniform vec3 diffuse;
uniform float opacity;
#include <common>
#include <uv_pars_fragment>
#include <map_pars_fragment>
#include <alphamap_pars_fragment>
#include <alphatest_pars_fragment>
#include <alphahash_pars_fragment>
#include <fog_pars_fragment>
#include <logdepthbuf_pars_fragment>
#include <clipping_planes_pars_fragment>
void main() {
	vec4 diffuseColor = vec4( diffuse, opacity );
	#include <clipping_planes_fragment>
	vec3 outgoingLight = vec3( 0.0 );
	#include <logdepthbuf_fragment>
	#include <map_fragment>
	#include <alphamap_fragment>
	#include <alphatest_fragment>
	#include <alphahash_fragment>
	outgoingLight = diffuseColor.rgb;
	#include <opaque_fragment>
	#include <tonemapping_fragment>
	#include <colorspace_fragment>
	#include <fog_fragment>
}`,wt={alphahash_fragment:iy,alphahash_pars_fragment:ay,alphamap_fragment:ry,alphamap_pars_fragment:sy,alphatest_fragment:oy,alphatest_pars_fragment:ly,aomap_fragment:cy,aomap_pars_fragment:uy,batching_pars_vertex:fy,batching_vertex:dy,begin_vertex:hy,beginnormal_vertex:py,bsdfs:my,iridescence_fragment:vy,bumpmap_pars_fragment:gy,clipping_planes_fragment:_y,clipping_planes_pars_fragment:Ey,clipping_planes_pars_vertex:Sy,clipping_planes_vertex:xy,color_fragment:Ty,color_pars_fragment:My,color_pars_vertex:yy,color_vertex:by,common:Ay,cube_uv_reflection_fragment:Ry,defaultnormal_vertex:Cy,displacementmap_pars_vertex:Uy,displacementmap_vertex:Dy,emissivemap_fragment:wy,emissivemap_pars_fragment:Ny,colorspace_fragment:Ly,colorspace_pars_fragment:Oy,envmap_fragment:Py,envmap_common_pars_fragment:Iy,envmap_pars_fragment:By,envmap_pars_vertex:Fy,envmap_physical_pars_fragment:Zy,envmap_vertex:Hy,fog_vertex:zy,fog_pars_vertex:Gy,fog_fragment:Vy,fog_pars_fragment:Xy,gradientmap_pars_fragment:Wy,lightmap_pars_fragment:ky,lights_lambert_fragment:jy,lights_lambert_pars_fragment:Yy,lights_pars_begin:qy,lights_toon_fragment:Ky,lights_toon_pars_fragment:Qy,lights_phong_fragment:Jy,lights_phong_pars_fragment:$y,lights_physical_fragment:e1,lights_physical_pars_fragment:t1,lights_fragment_begin:n1,lights_fragment_maps:i1,lights_fragment_end:a1,logdepthbuf_fragment:r1,logdepthbuf_pars_fragment:s1,logdepthbuf_pars_vertex:o1,logdepthbuf_vertex:l1,map_fragment:c1,map_pars_fragment:u1,map_particle_fragment:f1,map_particle_pars_fragment:d1,metalnessmap_fragment:h1,metalnessmap_pars_fragment:p1,morphinstance_vertex:m1,morphcolor_vertex:v1,morphnormal_vertex:g1,morphtarget_pars_vertex:_1,morphtarget_vertex:E1,normal_fragment_begin:S1,normal_fragment_maps:x1,normal_pars_fragment:T1,normal_pars_vertex:M1,normal_vertex:y1,normalmap_pars_fragment:b1,clearcoat_normal_fragment_begin:A1,clearcoat_normal_fragment_maps:R1,clearcoat_pars_fragment:C1,iridescence_pars_fragment:U1,opaque_fragment:D1,packing:w1,premultiplied_alpha_fragment:N1,project_vertex:L1,dithering_fragment:O1,dithering_pars_fragment:P1,roughnessmap_fragment:I1,roughnessmap_pars_fragment:B1,shadowmap_pars_fragment:F1,shadowmap_pars_vertex:H1,shadowmap_vertex:z1,shadowmask_pars_fragment:G1,skinbase_vertex:V1,skinning_pars_vertex:X1,skinning_vertex:W1,skinnormal_vertex:k1,specularmap_fragment:j1,specularmap_pars_fragment:Y1,tonemapping_fragment:q1,tonemapping_pars_fragment:Z1,transmission_fragment:K1,transmission_pars_fragment:Q1,uv_pars_fragment:J1,uv_pars_vertex:$1,uv_vertex:eb,worldpos_vertex:tb,background_vert:nb,background_frag:ib,backgroundCube_vert:ab,backgroundCube_frag:rb,cube_vert:sb,cube_frag:ob,depth_vert:lb,depth_frag:cb,distance_vert:ub,distance_frag:fb,equirect_vert:db,equirect_frag:hb,linedashed_vert:pb,linedashed_frag:mb,meshbasic_vert:vb,meshbasic_frag:gb,meshlambert_vert:_b,meshlambert_frag:Eb,meshmatcap_vert:Sb,meshmatcap_frag:xb,meshnormal_vert:Tb,meshnormal_frag:Mb,meshphong_vert:yb,meshphong_frag:bb,meshphysical_vert:Ab,meshphysical_frag:Rb,meshtoon_vert:Cb,meshtoon_frag:Ub,points_vert:Db,points_frag:wb,shadow_vert:Nb,shadow_frag:Lb,sprite_vert:Ob,sprite_frag:Pb},Ke={common:{diffuse:{value:new xt(16777215)},opacity:{value:1},map:{value:null},mapTransform:{value:new Yt},alphaMap:{value:null},alphaMapTransform:{value:new Yt},alphaTest:{value:0}},specularmap:{specularMap:{value:null},specularMapTransform:{value:new Yt}},envmap:{envMap:{value:null},envMapRotation:{value:new Yt},flipEnvMap:{value:-1},reflectivity:{value:1},ior:{value:1.5},refractionRatio:{value:.98},dfgLUT:{value:null}},aomap:{aoMap:{value:null},aoMapIntensity:{value:1},aoMapTransform:{value:new Yt}},lightmap:{lightMap:{value:null},lightMapIntensity:{value:1},lightMapTransform:{value:new Yt}},bumpmap:{bumpMap:{value:null},bumpMapTransform:{value:new Yt},bumpScale:{value:1}},normalmap:{normalMap:{value:null},normalMapTransform:{value:new Yt},normalScale:{value:new Xt(1,1)}},displacementmap:{displacementMap:{value:null},displacementMapTransform:{value:new Yt},displacementScale:{value:1},displacementBias:{value:0}},emissivemap:{emissiveMap:{value:null},emissiveMapTransform:{value:new Yt}},metalnessmap:{metalnessMap:{value:null},metalnessMapTransform:{value:new Yt}},roughnessmap:{roughnessMap:{value:null},roughnessMapTransform:{value:new Yt}},gradientmap:{gradientMap:{value:null}},fog:{fogDensity:{value:25e-5},fogNear:{value:1},fogFar:{value:2e3},fogColor:{value:new xt(16777215)}},lights:{ambientLightColor:{value:[]},lightProbe:{value:[]},directionalLights:{value:[],properties:{direction:{},color:{}}},directionalLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},directionalShadowMap:{value:[]},directionalShadowMatrix:{value:[]},spotLights:{value:[],properties:{color:{},position:{},direction:{},distance:{},coneCos:{},penumbraCos:{},decay:{}}},spotLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{}}},spotLightMap:{value:[]},spotShadowMap:{value:[]},spotLightMatrix:{value:[]},pointLights:{value:[],properties:{color:{},position:{},decay:{},distance:{}}},pointLightShadows:{value:[],properties:{shadowIntensity:1,shadowBias:{},shadowNormalBias:{},shadowRadius:{},shadowMapSize:{},shadowCameraNear:{},shadowCameraFar:{}}},pointShadowMap:{value:[]},pointShadowMatrix:{value:[]},hemisphereLights:{value:[],properties:{direction:{},skyColor:{},groundColor:{}}},rectAreaLights:{value:[],properties:{color:{},position:{},width:{},height:{}}},ltc_1:{value:null},ltc_2:{value:null}},points:{diffuse:{value:new xt(16777215)},opacity:{value:1},size:{value:1},scale:{value:1},map:{value:null},alphaMap:{value:null},alphaMapTransform:{value:new Yt},alphaTest:{value:0},uvTransform:{value:new Yt}},sprite:{diffuse:{value:new xt(16777215)},opacity:{value:1},center:{value:new Xt(.5,.5)},rotation:{value:0},map:{value:null},mapTransform:{value:new Yt},alphaMap:{value:null},alphaMapTransform:{value:new Yt},alphaTest:{value:0}}},sa={basic:{uniforms:Ei([Ke.common,Ke.specularmap,Ke.envmap,Ke.aomap,Ke.lightmap,Ke.fog]),vertexShader:wt.meshbasic_vert,fragmentShader:wt.meshbasic_frag},lambert:{uniforms:Ei([Ke.common,Ke.specularmap,Ke.envmap,Ke.aomap,Ke.lightmap,Ke.emissivemap,Ke.bumpmap,Ke.normalmap,Ke.displacementmap,Ke.fog,Ke.lights,{emissive:{value:new xt(0)}}]),vertexShader:wt.meshlambert_vert,fragmentShader:wt.meshlambert_frag},phong:{uniforms:Ei([Ke.common,Ke.specularmap,Ke.envmap,Ke.aomap,Ke.lightmap,Ke.emissivemap,Ke.bumpmap,Ke.normalmap,Ke.displacementmap,Ke.fog,Ke.lights,{emissive:{value:new xt(0)},specular:{value:new xt(1118481)},shininess:{value:30}}]),vertexShader:wt.meshphong_vert,fragmentShader:wt.meshphong_frag},standard:{uniforms:Ei([Ke.common,Ke.envmap,Ke.aomap,Ke.lightmap,Ke.emissivemap,Ke.bumpmap,Ke.normalmap,Ke.displacementmap,Ke.roughnessmap,Ke.metalnessmap,Ke.fog,Ke.lights,{emissive:{value:new xt(0)},roughness:{value:1},metalness:{value:0},envMapIntensity:{value:1}}]),vertexShader:wt.meshphysical_vert,fragmentShader:wt.meshphysical_frag},toon:{uniforms:Ei([Ke.common,Ke.aomap,Ke.lightmap,Ke.emissivemap,Ke.bumpmap,Ke.normalmap,Ke.displacementmap,Ke.gradientmap,Ke.fog,Ke.lights,{emissive:{value:new xt(0)}}]),vertexShader:wt.meshtoon_vert,fragmentShader:wt.meshtoon_frag},matcap:{uniforms:Ei([Ke.common,Ke.bumpmap,Ke.normalmap,Ke.displacementmap,Ke.fog,{matcap:{value:null}}]),vertexShader:wt.meshmatcap_vert,fragmentShader:wt.meshmatcap_frag},points:{uniforms:Ei([Ke.points,Ke.fog]),vertexShader:wt.points_vert,fragmentShader:wt.points_frag},dashed:{uniforms:Ei([Ke.common,Ke.fog,{scale:{value:1},dashSize:{value:1},totalSize:{value:2}}]),vertexShader:wt.linedashed_vert,fragmentShader:wt.linedashed_frag},depth:{uniforms:Ei([Ke.common,Ke.displacementmap]),vertexShader:wt.depth_vert,fragmentShader:wt.depth_frag},normal:{uniforms:Ei([Ke.common,Ke.bumpmap,Ke.normalmap,Ke.displacementmap,{opacity:{value:1}}]),vertexShader:wt.meshnormal_vert,fragmentShader:wt.meshnormal_frag},sprite:{uniforms:Ei([Ke.sprite,Ke.fog]),vertexShader:wt.sprite_vert,fragmentShader:wt.sprite_frag},background:{uniforms:{uvTransform:{value:new Yt},t2D:{value:null},backgroundIntensity:{value:1}},vertexShader:wt.background_vert,fragmentShader:wt.background_frag},backgroundCube:{uniforms:{envMap:{value:null},flipEnvMap:{value:-1},backgroundBlurriness:{value:0},backgroundIntensity:{value:1},backgroundRotation:{value:new Yt}},vertexShader:wt.backgroundCube_vert,fragmentShader:wt.backgroundCube_frag},cube:{uniforms:{tCube:{value:null},tFlip:{value:-1},opacity:{value:1}},vertexShader:wt.cube_vert,fragmentShader:wt.cube_frag},equirect:{uniforms:{tEquirect:{value:null}},vertexShader:wt.equirect_vert,fragmentShader:wt.equirect_frag},distance:{uniforms:Ei([Ke.common,Ke.displacementmap,{referencePosition:{value:new et},nearDistance:{value:1},farDistance:{value:1e3}}]),vertexShader:wt.distance_vert,fragmentShader:wt.distance_frag},shadow:{uniforms:Ei([Ke.lights,Ke.fog,{color:{value:new xt(0)},opacity:{value:1}}]),vertexShader:wt.shadow_vert,fragmentShader:wt.shadow_frag}};sa.physical={uniforms:Ei([sa.standard.uniforms,{clearcoat:{value:0},clearcoatMap:{value:null},clearcoatMapTransform:{value:new Yt},clearcoatNormalMap:{value:null},clearcoatNormalMapTransform:{value:new Yt},clearcoatNormalScale:{value:new Xt(1,1)},clearcoatRoughness:{value:0},clearcoatRoughnessMap:{value:null},clearcoatRoughnessMapTransform:{value:new Yt},dispersion:{value:0},iridescence:{value:0},iridescenceMap:{value:null},iridescenceMapTransform:{value:new Yt},iridescenceIOR:{value:1.3},iridescenceThicknessMinimum:{value:100},iridescenceThicknessMaximum:{value:400},iridescenceThicknessMap:{value:null},iridescenceThicknessMapTransform:{value:new Yt},sheen:{value:0},sheenColor:{value:new xt(0)},sheenColorMap:{value:null},sheenColorMapTransform:{value:new Yt},sheenRoughness:{value:1},sheenRoughnessMap:{value:null},sheenRoughnessMapTransform:{value:new Yt},transmission:{value:0},transmissionMap:{value:null},transmissionMapTransform:{value:new Yt},transmissionSamplerSize:{value:new Xt},transmissionSamplerMap:{value:null},thickness:{value:0},thicknessMap:{value:null},thicknessMapTransform:{value:new Yt},attenuationDistance:{value:0},attenuationColor:{value:new xt(0)},specularColor:{value:new xt(1,1,1)},specularColorMap:{value:null},specularColorMapTransform:{value:new Yt},specularIntensity:{value:1},specularIntensityMap:{value:null},specularIntensityMapTransform:{value:new Yt},anisotropyVector:{value:new Xt},anisotropyMap:{value:null},anisotropyMapTransform:{value:new Yt}}]),vertexShader:wt.meshphysical_vert,fragmentShader:wt.meshphysical_frag};const El={r:0,b:0,g:0},Mr=new lc,Ib=new ir;function Bb(e,a,i,s,o,c,u){const d=new xt(0);let h=c===!0?0:1,g,_,m=null,E=0,M=null;function R(D){let U=D.isScene===!0?D.background:null;return U&&U.isTexture&&(U=(D.backgroundBlurriness>0?i:a).get(U)),U}function C(D){let U=!1;const L=R(D);L===null?v(d,h):L&&L.isColor&&(v(L,1),U=!0);const N=e.xr.getEnvironmentBlendMode();N==="additive"?s.buffers.color.setClear(0,0,0,1,u):N==="alpha-blend"&&s.buffers.color.setClear(0,0,0,0,u),(e.autoClear||U)&&(s.buffers.depth.setTest(!0),s.buffers.depth.setMask(!0),s.buffers.color.setMask(!0),e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil))}function S(D,U){const L=R(U);L&&(L.isCubeTexture||L.mapping===Oo)?(_===void 0&&(_=new Oi(new oc(1,1,1),new On({name:"BackgroundCubeMaterial",uniforms:_m(sa.backgroundCube.uniforms),vertexShader:sa.backgroundCube.vertexShader,fragmentShader:sa.backgroundCube.fragmentShader,side:ti,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),_.geometry.deleteAttribute("normal"),_.geometry.deleteAttribute("uv"),_.onBeforeRender=function(N,z,P){this.matrixWorld.copyPosition(P.matrixWorld)},Object.defineProperty(_.material,"envMap",{get:function(){return this.uniforms.envMap.value}}),o.update(_)),Mr.copy(U.backgroundRotation),Mr.x*=-1,Mr.y*=-1,Mr.z*=-1,L.isCubeTexture&&L.isRenderTargetTexture===!1&&(Mr.y*=-1,Mr.z*=-1),_.material.uniforms.envMap.value=L,_.material.uniforms.flipEnvMap.value=L.isCubeTexture&&L.isRenderTargetTexture===!1?-1:1,_.material.uniforms.backgroundBlurriness.value=U.backgroundBlurriness,_.material.uniforms.backgroundIntensity.value=U.backgroundIntensity,_.material.uniforms.backgroundRotation.value.setFromMatrix4(Ib.makeRotationFromEuler(Mr)),_.material.toneMapped=Rn.getTransfer(L.colorSpace)!==hn,(m!==L||E!==L.version||M!==e.toneMapping)&&(_.material.needsUpdate=!0,m=L,E=L.version,M=e.toneMapping),_.layers.enableAll(),D.unshift(_,_.geometry,_.material,0,0,null)):L&&L.isTexture&&(g===void 0&&(g=new Oi(new Ds(2,2),new On({name:"BackgroundMaterial",uniforms:_m(sa.background.uniforms),vertexShader:sa.background.vertexShader,fragmentShader:sa.background.fragmentShader,side:Lr,depthTest:!1,depthWrite:!1,fog:!1,allowOverride:!1})),g.geometry.deleteAttribute("normal"),Object.defineProperty(g.material,"map",{get:function(){return this.uniforms.t2D.value}}),o.update(g)),g.material.uniforms.t2D.value=L,g.material.uniforms.backgroundIntensity.value=U.backgroundIntensity,g.material.toneMapped=Rn.getTransfer(L.colorSpace)!==hn,L.matrixAutoUpdate===!0&&L.updateMatrix(),g.material.uniforms.uvTransform.value.copy(L.matrix),(m!==L||E!==L.version||M!==e.toneMapping)&&(g.material.needsUpdate=!0,m=L,E=L.version,M=e.toneMapping),g.layers.enableAll(),D.unshift(g,g.geometry,g.material,0,0,null))}function v(D,U){D.getRGB(El,Cg(e)),s.buffers.color.setClear(El.r,El.g,El.b,U,u)}function T(){_!==void 0&&(_.geometry.dispose(),_.material.dispose(),_=void 0),g!==void 0&&(g.geometry.dispose(),g.material.dispose(),g=void 0)}return{getClearColor:function(){return d},setClearColor:function(D,U=1){d.set(D),h=U,v(d,h)},getClearAlpha:function(){return h},setClearAlpha:function(D){h=D,v(d,h)},render:C,addToRenderList:S,dispose:T}}function Fb(e,a){const i=e.getParameter(e.MAX_VERTEX_ATTRIBS),s={},o=E(null);let c=o,u=!1;function d(y,B,Z,j,W){let k=!1;const G=m(j,Z,B);c!==G&&(c=G,g(c.object)),k=M(y,j,Z,W),k&&R(y,j,Z,W),W!==null&&a.update(W,e.ELEMENT_ARRAY_BUFFER),(k||u)&&(u=!1,U(y,B,Z,j),W!==null&&e.bindBuffer(e.ELEMENT_ARRAY_BUFFER,a.get(W).buffer))}function h(){return e.createVertexArray()}function g(y){return e.bindVertexArray(y)}function _(y){return e.deleteVertexArray(y)}function m(y,B,Z){const j=Z.wireframe===!0;let W=s[y.id];W===void 0&&(W={},s[y.id]=W);let k=W[B.id];k===void 0&&(k={},W[B.id]=k);let G=k[j];return G===void 0&&(G=E(h()),k[j]=G),G}function E(y){const B=[],Z=[],j=[];for(let W=0;W<i;W++)B[W]=0,Z[W]=0,j[W]=0;return{geometry:null,program:null,wireframe:!1,newAttributes:B,enabledAttributes:Z,attributeDivisors:j,object:y,attributes:{},index:null}}function M(y,B,Z,j){const W=c.attributes,k=B.attributes;let G=0;const q=Z.getAttributes();for(const re in q)if(q[re].location>=0){const pe=W[re];let _e=k[re];if(_e===void 0&&(re==="instanceMatrix"&&y.instanceMatrix&&(_e=y.instanceMatrix),re==="instanceColor"&&y.instanceColor&&(_e=y.instanceColor)),pe===void 0||pe.attribute!==_e||_e&&pe.data!==_e.data)return!0;G++}return c.attributesNum!==G||c.index!==j}function R(y,B,Z,j){const W={},k=B.attributes;let G=0;const q=Z.getAttributes();for(const re in q)if(q[re].location>=0){let pe=k[re];pe===void 0&&(re==="instanceMatrix"&&y.instanceMatrix&&(pe=y.instanceMatrix),re==="instanceColor"&&y.instanceColor&&(pe=y.instanceColor));const _e={};_e.attribute=pe,pe&&pe.data&&(_e.data=pe.data),W[re]=_e,G++}c.attributes=W,c.attributesNum=G,c.index=j}function C(){const y=c.newAttributes;for(let B=0,Z=y.length;B<Z;B++)y[B]=0}function S(y){v(y,0)}function v(y,B){const Z=c.newAttributes,j=c.enabledAttributes,W=c.attributeDivisors;Z[y]=1,j[y]===0&&(e.enableVertexAttribArray(y),j[y]=1),W[y]!==B&&(e.vertexAttribDivisor(y,B),W[y]=B)}function T(){const y=c.newAttributes,B=c.enabledAttributes;for(let Z=0,j=B.length;Z<j;Z++)B[Z]!==y[Z]&&(e.disableVertexAttribArray(Z),B[Z]=0)}function D(y,B,Z,j,W,k,G){G===!0?e.vertexAttribIPointer(y,B,Z,W,k):e.vertexAttribPointer(y,B,Z,j,W,k)}function U(y,B,Z,j){C();const W=j.attributes,k=Z.getAttributes(),G=B.defaultAttributeValues;for(const q in k){const re=k[q];if(re.location>=0){let fe=W[q];if(fe===void 0&&(q==="instanceMatrix"&&y.instanceMatrix&&(fe=y.instanceMatrix),q==="instanceColor"&&y.instanceColor&&(fe=y.instanceColor)),fe!==void 0){const pe=fe.normalized,_e=fe.itemSize,Me=a.get(fe);if(Me===void 0)continue;const Ne=Me.buffer,we=Me.type,gt=Me.bytesPerElement,ce=we===e.INT||we===e.UNSIGNED_INT||fe.gpuType===sc;if(fe.isInterleavedBufferAttribute){const xe=fe.data,Ge=xe.stride,St=fe.offset;if(xe.isInstancedInterleavedBuffer){for(let Ze=0;Ze<re.locationSize;Ze++)v(re.location+Ze,xe.meshPerAttribute);y.isInstancedMesh!==!0&&j._maxInstanceCount===void 0&&(j._maxInstanceCount=xe.meshPerAttribute*xe.count)}else for(let Ze=0;Ze<re.locationSize;Ze++)S(re.location+Ze);e.bindBuffer(e.ARRAY_BUFFER,Ne);for(let Ze=0;Ze<re.locationSize;Ze++)D(re.location+Ze,_e/re.locationSize,we,pe,Ge*gt,(St+_e/re.locationSize*Ze)*gt,ce)}else{if(fe.isInstancedBufferAttribute){for(let xe=0;xe<re.locationSize;xe++)v(re.location+xe,fe.meshPerAttribute);y.isInstancedMesh!==!0&&j._maxInstanceCount===void 0&&(j._maxInstanceCount=fe.meshPerAttribute*fe.count)}else for(let xe=0;xe<re.locationSize;xe++)S(re.location+xe);e.bindBuffer(e.ARRAY_BUFFER,Ne);for(let xe=0;xe<re.locationSize;xe++)D(re.location+xe,_e/re.locationSize,we,pe,_e*gt,_e/re.locationSize*xe*gt,ce)}}else if(G!==void 0){const pe=G[q];if(pe!==void 0)switch(pe.length){case 2:e.vertexAttrib2fv(re.location,pe);break;case 3:e.vertexAttrib3fv(re.location,pe);break;case 4:e.vertexAttrib4fv(re.location,pe);break;default:e.vertexAttrib1fv(re.location,pe)}}}}T()}function L(){P();for(const y in s){const B=s[y];for(const Z in B){const j=B[Z];for(const W in j)_(j[W].object),delete j[W];delete B[Z]}delete s[y]}}function N(y){if(s[y.id]===void 0)return;const B=s[y.id];for(const Z in B){const j=B[Z];for(const W in j)_(j[W].object),delete j[W];delete B[Z]}delete s[y.id]}function z(y){for(const B in s){const Z=s[B];if(Z[y.id]===void 0)continue;const j=Z[y.id];for(const W in j)_(j[W].object),delete j[W];delete Z[y.id]}}function P(){x(),u=!0,c!==o&&(c=o,g(c.object))}function x(){o.geometry=null,o.program=null,o.wireframe=!1}return{setup:d,reset:P,resetDefaultState:x,dispose:L,releaseStatesOfGeometry:N,releaseStatesOfProgram:z,initAttributes:C,enableAttribute:S,disableUnusedAttributes:T}}function Hb(e,a,i){let s;function o(g){s=g}function c(g,_){e.drawArrays(s,g,_),i.update(_,s,1)}function u(g,_,m){m!==0&&(e.drawArraysInstanced(s,g,_,m),i.update(_,s,m))}function d(g,_,m){if(m===0)return;a.get("WEBGL_multi_draw").multiDrawArraysWEBGL(s,g,0,_,0,m);let M=0;for(let R=0;R<m;R++)M+=_[R];i.update(M,s,1)}function h(g,_,m,E){if(m===0)return;const M=a.get("WEBGL_multi_draw");if(M===null)for(let R=0;R<g.length;R++)u(g[R],_[R],E[R]);else{M.multiDrawArraysInstancedWEBGL(s,g,0,_,0,E,0,m);let R=0;for(let C=0;C<m;C++)R+=_[C]*E[C];i.update(R,s,1)}}this.setMode=o,this.render=c,this.renderInstances=u,this.renderMultiDraw=d,this.renderMultiDrawInstances=h}function zb(e,a,i,s){let o;function c(){if(o!==void 0)return o;if(a.has("EXT_texture_filter_anisotropic")===!0){const z=a.get("EXT_texture_filter_anisotropic");o=e.getParameter(z.MAX_TEXTURE_MAX_ANISOTROPY_EXT)}else o=0;return o}function u(z){return!(z!==oi&&s.convert(z)!==e.getParameter(e.IMPLEMENTATION_COLOR_READ_FORMAT))}function d(z){const P=z===Un&&(a.has("EXT_color_buffer_half_float")||a.has("EXT_color_buffer_float"));return!(z!==Ln&&s.convert(z)!==e.getParameter(e.IMPLEMENTATION_COLOR_READ_TYPE)&&z!==zn&&!P)}function h(z){if(z==="highp"){if(e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.HIGH_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.HIGH_FLOAT).precision>0)return"highp";z="mediump"}return z==="mediump"&&e.getShaderPrecisionFormat(e.VERTEX_SHADER,e.MEDIUM_FLOAT).precision>0&&e.getShaderPrecisionFormat(e.FRAGMENT_SHADER,e.MEDIUM_FLOAT).precision>0?"mediump":"lowp"}let g=i.precision!==void 0?i.precision:"highp";const _=h(g);_!==g&&(dn("WebGLRenderer:",g,"not supported, using",_,"instead."),g=_);const m=i.logarithmicDepthBuffer===!0,E=i.reversedDepthBuffer===!0&&a.has("EXT_clip_control"),M=e.getParameter(e.MAX_TEXTURE_IMAGE_UNITS),R=e.getParameter(e.MAX_VERTEX_TEXTURE_IMAGE_UNITS),C=e.getParameter(e.MAX_TEXTURE_SIZE),S=e.getParameter(e.MAX_CUBE_MAP_TEXTURE_SIZE),v=e.getParameter(e.MAX_VERTEX_ATTRIBS),T=e.getParameter(e.MAX_VERTEX_UNIFORM_VECTORS),D=e.getParameter(e.MAX_VARYING_VECTORS),U=e.getParameter(e.MAX_FRAGMENT_UNIFORM_VECTORS),L=e.getParameter(e.MAX_SAMPLES),N=e.getParameter(e.SAMPLES);return{isWebGL2:!0,getMaxAnisotropy:c,getMaxPrecision:h,textureFormatReadable:u,textureTypeReadable:d,precision:g,logarithmicDepthBuffer:m,reversedDepthBuffer:E,maxTextures:M,maxVertexTextures:R,maxTextureSize:C,maxCubemapSize:S,maxAttributes:v,maxVertexUniforms:T,maxVaryings:D,maxFragmentUniforms:U,maxSamples:L,samples:N}}function Gb(e){const a=this;let i=null,s=0,o=!1,c=!1;const u=new mg,d=new Yt,h={value:null,needsUpdate:!1};this.uniform=h,this.numPlanes=0,this.numIntersection=0,this.init=function(m,E){const M=m.length!==0||E||s!==0||o;return o=E,s=m.length,M},this.beginShadows=function(){c=!0,_(null)},this.endShadows=function(){c=!1},this.setGlobalState=function(m,E){i=_(m,E,0)},this.setState=function(m,E,M){const R=m.clippingPlanes,C=m.clipIntersection,S=m.clipShadows,v=e.get(m);if(!o||R===null||R.length===0||c&&!S)c?_(null):g();else{const T=c?0:s,D=T*4;let U=v.clippingState||null;h.value=U,U=_(R,E,D,M);for(let L=0;L!==D;++L)U[L]=i[L];v.clippingState=U,this.numIntersection=C?this.numPlanes:0,this.numPlanes+=T}};function g(){h.value!==i&&(h.value=i,h.needsUpdate=s>0),a.numPlanes=s,a.numIntersection=0}function _(m,E,M,R){const C=m!==null?m.length:0;let S=null;if(C!==0){if(S=h.value,R!==!0||S===null){const v=M+C*4,T=E.matrixWorldInverse;d.getNormalMatrix(T),(S===null||S.length<v)&&(S=new Float32Array(v));for(let D=0,U=M;D!==C;++D,U+=4)u.copy(m[D]).applyMatrix4(T,d),u.normal.toArray(S,U),S[U+3]=u.constant}h.value=S,h.needsUpdate=!0}return a.numPlanes=C,a.numIntersection=0,S}}function Vb(e){let a=new WeakMap;function i(u,d){return d===bo?u.mapping=Br:d===Zl&&(u.mapping=Fr),u}function s(u){if(u&&u.isTexture){const d=u.mapping;if(d===bo||d===Zl)if(a.has(u)){const h=a.get(u).texture;return i(h,u.mapping)}else{const h=u.image;if(h&&h.height>0){const g=new rc(h.height);return g.fromEquirectangularTexture(e,u),a.set(u,g),u.addEventListener("dispose",o),i(g.texture,u.mapping)}else return null}}return u}function o(u){const d=u.target;d.removeEventListener("dispose",o);const h=a.get(d);h!==void 0&&(a.delete(d),h.dispose())}function c(){a=new WeakMap}return{get:s,dispose:c}}const tr=4,Sm=[.125,.215,.35,.446,.526,.582],Rr=20,Xb=256,no=new ar,xm=new xt;let Bu=null,Fu=0,Hu=0,zu=!1;const Wb=new et;class rd{constructor(a){this._renderer=a,this._pingPongRenderTarget=null,this._lodMax=0,this._cubeSize=0,this._sizeLods=[],this._sigmas=[],this._lodMeshes=[],this._backgroundBox=null,this._cubemapMaterial=null,this._equirectMaterial=null,this._blurMaterial=null,this._ggxMaterial=null}fromScene(a,i=0,s=.1,o=100,c={}){const{size:u=256,position:d=Wb}=c;Bu=this._renderer.getRenderTarget(),Fu=this._renderer.getActiveCubeFace(),Hu=this._renderer.getActiveMipmapLevel(),zu=this._renderer.xr.enabled,this._renderer.xr.enabled=!1,this._setSize(u);const h=this._allocateTargets();return h.depthBuffer=!0,this._sceneToCubeUV(a,s,o,h,d),i>0&&this._blur(h,0,0,i),this._applyPMREM(h),this._cleanup(h),h}fromEquirectangular(a,i=null){return this._fromTexture(a,i)}fromCubemap(a,i=null){return this._fromTexture(a,i)}compileCubemapShader(){this._cubemapMaterial===null&&(this._cubemapMaterial=ym(),this._compileMaterial(this._cubemapMaterial))}compileEquirectangularShader(){this._equirectMaterial===null&&(this._equirectMaterial=Mm(),this._compileMaterial(this._equirectMaterial))}dispose(){this._dispose(),this._cubemapMaterial!==null&&this._cubemapMaterial.dispose(),this._equirectMaterial!==null&&this._equirectMaterial.dispose(),this._backgroundBox!==null&&(this._backgroundBox.geometry.dispose(),this._backgroundBox.material.dispose())}_setSize(a){this._lodMax=Math.floor(Math.log2(a)),this._cubeSize=Math.pow(2,this._lodMax)}_dispose(){this._blurMaterial!==null&&this._blurMaterial.dispose(),this._ggxMaterial!==null&&this._ggxMaterial.dispose(),this._pingPongRenderTarget!==null&&this._pingPongRenderTarget.dispose();for(let a=0;a<this._lodMeshes.length;a++)this._lodMeshes[a].geometry.dispose()}_cleanup(a){this._renderer.setRenderTarget(Bu,Fu,Hu),this._renderer.xr.enabled=zu,a.scissorTest=!1,ps(a,0,0,a.width,a.height)}_fromTexture(a,i){a.mapping===Br||a.mapping===Fr?this._setSize(a.image.length===0?16:a.image[0].width||a.image[0].image.width):this._setSize(a.image.width/4),Bu=this._renderer.getRenderTarget(),Fu=this._renderer.getActiveCubeFace(),Hu=this._renderer.getActiveMipmapLevel(),zu=this._renderer.xr.enabled,this._renderer.xr.enabled=!1;const s=i||this._allocateTargets();return this._textureToCubeUV(a,s),this._applyPMREM(s),this._cleanup(s),s}_allocateTargets(){const a=3*Math.max(this._cubeSize,112),i=4*this._cubeSize,s={magFilter:cn,minFilter:cn,generateMipmaps:!1,type:Un,format:oi,colorSpace:oa,depthBuffer:!1},o=Tm(a,i,s);if(this._pingPongRenderTarget===null||this._pingPongRenderTarget.width!==a||this._pingPongRenderTarget.height!==i){this._pingPongRenderTarget!==null&&this._dispose(),this._pingPongRenderTarget=Tm(a,i,s);const{_lodMax:c}=this;({lodMeshes:this._lodMeshes,sizeLods:this._sizeLods,sigmas:this._sigmas}=kb(c)),this._blurMaterial=Yb(c,a,i),this._ggxMaterial=jb(c,a,i)}return o}_compileMaterial(a){const i=new Oi(new zr,a);this._renderer.compile(i,no)}_sceneToCubeUV(a,i,s,o,c){const h=new va(90,1,i,s),g=[1,-1,1,1,1,1],_=[1,1,1,-1,-1,-1],m=this._renderer,E=m.autoClear,M=m.toneMapping;m.getClearColor(xm),m.toneMapping=Li,m.autoClear=!1,m.state.buffers.depth.getReversed()&&(m.setRenderTarget(o),m.clearDepth(),m.setRenderTarget(null)),this._backgroundBox===null&&(this._backgroundBox=new Oi(new oc,new zd({name:"PMREM.Background",side:ti,depthWrite:!1,depthTest:!1})));const C=this._backgroundBox,S=C.material;let v=!1;const T=a.background;T?T.isColor&&(S.color.copy(T),a.background=null,v=!0):(S.color.copy(xm),v=!0);for(let D=0;D<6;D++){const U=D%3;U===0?(h.up.set(0,g[D],0),h.position.set(c.x,c.y,c.z),h.lookAt(c.x+_[D],c.y,c.z)):U===1?(h.up.set(0,0,g[D]),h.position.set(c.x,c.y,c.z),h.lookAt(c.x,c.y+_[D],c.z)):(h.up.set(0,g[D],0),h.position.set(c.x,c.y,c.z),h.lookAt(c.x,c.y,c.z+_[D]));const L=this._cubeSize;ps(o,U*L,D>2?L:0,L,L),m.setRenderTarget(o),v&&m.render(C,h),m.render(a,h)}m.toneMapping=M,m.autoClear=E,a.background=T}_textureToCubeUV(a,i){const s=this._renderer,o=a.mapping===Br||a.mapping===Fr;o?(this._cubemapMaterial===null&&(this._cubemapMaterial=ym()),this._cubemapMaterial.uniforms.flipEnvMap.value=a.isRenderTargetTexture===!1?-1:1):this._equirectMaterial===null&&(this._equirectMaterial=Mm());const c=o?this._cubemapMaterial:this._equirectMaterial,u=this._lodMeshes[0];u.material=c;const d=c.uniforms;d.envMap.value=a;const h=this._cubeSize;ps(i,0,0,3*h,2*h),s.setRenderTarget(i),s.render(u,no)}_applyPMREM(a){const i=this._renderer,s=i.autoClear;i.autoClear=!1;const o=this._lodMeshes.length;for(let c=1;c<o;c++)this._applyGGXFilter(a,c-1,c);i.autoClear=s}_applyGGXFilter(a,i,s){const o=this._renderer,c=this._pingPongRenderTarget,u=this._ggxMaterial,d=this._lodMeshes[s];d.material=u;const h=u.uniforms,g=s/(this._lodMeshes.length-1),_=i/(this._lodMeshes.length-1),m=Math.sqrt(g*g-_*_),E=0+g*1.25,M=m*E,{_lodMax:R}=this,C=this._sizeLods[s],S=3*C*(s>R-tr?s-R+tr:0),v=4*(this._cubeSize-C);h.envMap.value=a.texture,h.roughness.value=M,h.mipInt.value=R-i,ps(c,S,v,3*C,2*C),o.setRenderTarget(c),o.render(d,no),h.envMap.value=c.texture,h.roughness.value=0,h.mipInt.value=R-s,ps(a,S,v,3*C,2*C),o.setRenderTarget(a),o.render(d,no)}_blur(a,i,s,o,c){const u=this._pingPongRenderTarget;this._halfBlur(a,u,i,s,o,"latitudinal",c),this._halfBlur(u,a,s,s,o,"longitudinal",c)}_halfBlur(a,i,s,o,c,u,d){const h=this._renderer,g=this._blurMaterial;u!=="latitudinal"&&u!=="longitudinal"&&_n("blur direction must be either latitudinal or longitudinal!");const _=3,m=this._lodMeshes[o];m.material=g;const E=g.uniforms,M=this._sizeLods[s]-1,R=isFinite(c)?Math.PI/(2*M):2*Math.PI/(2*Rr-1),C=c/R,S=isFinite(c)?1+Math.floor(_*C):Rr;S>Rr&&dn(`sigmaRadians, ${c}, is too large and will clip, as it requested ${S} samples when the maximum is set to ${Rr}`);const v=[];let T=0;for(let z=0;z<Rr;++z){const P=z/C,x=Math.exp(-P*P/2);v.push(x),z===0?T+=x:z<S&&(T+=2*x)}for(let z=0;z<v.length;z++)v[z]=v[z]/T;E.envMap.value=a.texture,E.samples.value=S,E.weights.value=v,E.latitudinal.value=u==="latitudinal",d&&(E.poleAxis.value=d);const{_lodMax:D}=this;E.dTheta.value=R,E.mipInt.value=D-s;const U=this._sizeLods[o],L=3*U*(o>D-tr?o-D+tr:0),N=4*(this._cubeSize-U);ps(i,L,N,3*U,2*U),h.setRenderTarget(i),h.render(m,no)}}function kb(e){const a=[],i=[],s=[];let o=e;const c=e-tr+1+Sm.length;for(let u=0;u<c;u++){const d=Math.pow(2,o);a.push(d);let h=1/d;u>e-tr?h=Sm[u-e+tr-1]:u===0&&(h=0),i.push(h);const g=1/(d-2),_=-g,m=1+g,E=[_,_,m,_,m,m,_,_,m,m,_,m],M=6,R=6,C=3,S=2,v=1,T=new Float32Array(C*R*M),D=new Float32Array(S*R*M),U=new Float32Array(v*R*M);for(let N=0;N<M;N++){const z=N%3*2/3-1,P=N>2?0:-1,x=[z,P,0,z+2/3,P,0,z+2/3,P+1,0,z,P,0,z+2/3,P+1,0,z,P+1,0];T.set(x,C*R*N),D.set(E,S*R*N);const y=[N,N,N,N,N,N];U.set(y,v*R*N)}const L=new zr;L.setAttribute("position",new wa(T,C)),L.setAttribute("uv",new wa(D,S)),L.setAttribute("faceIndex",new wa(U,v)),s.push(new Oi(L,null)),o>tr&&o--}return{lodMeshes:s,sizeLods:a,sigmas:i}}function Tm(e,a,i){const s=new xn(e,a,i);return s.texture.mapping=Oo,s.texture.name="PMREM.cubeUv",s.scissorTest=!0,s}function ps(e,a,i,s,o){e.viewport.set(a,i,s,o),e.scissor.set(a,i,s,o)}function jb(e,a,i){return new On({name:"PMREMGGXConvolution",defines:{GGX_SAMPLES:Xb,CUBEUV_TEXEL_WIDTH:1/a,CUBEUV_TEXEL_HEIGHT:1/i,CUBEUV_MAX_MIP:`${e}.0`},uniforms:{envMap:{value:null},roughness:{value:0},mipInt:{value:0}},vertexShader:dc(),fragmentShader:`

			precision highp float;
			precision highp int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform float roughness;
			uniform float mipInt;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			#define PI 3.14159265359

			// Van der Corput radical inverse
			float radicalInverse_VdC(uint bits) {
				bits = (bits << 16u) | (bits >> 16u);
				bits = ((bits & 0x55555555u) << 1u) | ((bits & 0xAAAAAAAAu) >> 1u);
				bits = ((bits & 0x33333333u) << 2u) | ((bits & 0xCCCCCCCCu) >> 2u);
				bits = ((bits & 0x0F0F0F0Fu) << 4u) | ((bits & 0xF0F0F0F0u) >> 4u);
				bits = ((bits & 0x00FF00FFu) << 8u) | ((bits & 0xFF00FF00u) >> 8u);
				return float(bits) * 2.3283064365386963e-10; // / 0x100000000
			}

			// Hammersley sequence
			vec2 hammersley(uint i, uint N) {
				return vec2(float(i) / float(N), radicalInverse_VdC(i));
			}

			// GGX VNDF importance sampling (Eric Heitz 2018)
			// "Sampling the GGX Distribution of Visible Normals"
			// https://jcgt.org/published/0007/04/01/
			vec3 importanceSampleGGX_VNDF(vec2 Xi, vec3 V, float roughness) {
				float alpha = roughness * roughness;

				// Section 3.2: Transform view direction to hemisphere configuration
				vec3 Vh = normalize(vec3(alpha * V.x, alpha * V.y, V.z));

				// Section 4.1: Orthonormal basis
				float lensq = Vh.x * Vh.x + Vh.y * Vh.y;
				vec3 T1 = lensq > 0.0 ? vec3(-Vh.y, Vh.x, 0.0) / sqrt(lensq) : vec3(1.0, 0.0, 0.0);
				vec3 T2 = cross(Vh, T1);

				// Section 4.2: Parameterization of projected area
				float r = sqrt(Xi.x);
				float phi = 2.0 * PI * Xi.y;
				float t1 = r * cos(phi);
				float t2 = r * sin(phi);
				float s = 0.5 * (1.0 + Vh.z);
				t2 = (1.0 - s) * sqrt(1.0 - t1 * t1) + s * t2;

				// Section 4.3: Reprojection onto hemisphere
				vec3 Nh = t1 * T1 + t2 * T2 + sqrt(max(0.0, 1.0 - t1 * t1 - t2 * t2)) * Vh;

				// Section 3.4: Transform back to ellipsoid configuration
				return normalize(vec3(alpha * Nh.x, alpha * Nh.y, max(0.0, Nh.z)));
			}

			void main() {
				vec3 N = normalize(vOutputDirection);
				vec3 V = N; // Assume view direction equals normal for pre-filtering

				vec3 prefilteredColor = vec3(0.0);
				float totalWeight = 0.0;

				// For very low roughness, just sample the environment directly
				if (roughness < 0.001) {
					gl_FragColor = vec4(bilinearCubeUV(envMap, N, mipInt), 1.0);
					return;
				}

				// Tangent space basis for VNDF sampling
				vec3 up = abs(N.z) < 0.999 ? vec3(0.0, 0.0, 1.0) : vec3(1.0, 0.0, 0.0);
				vec3 tangent = normalize(cross(up, N));
				vec3 bitangent = cross(N, tangent);

				for(uint i = 0u; i < uint(GGX_SAMPLES); i++) {
					vec2 Xi = hammersley(i, uint(GGX_SAMPLES));

					// For PMREM, V = N, so in tangent space V is always (0, 0, 1)
					vec3 H_tangent = importanceSampleGGX_VNDF(Xi, vec3(0.0, 0.0, 1.0), roughness);

					// Transform H back to world space
					vec3 H = normalize(tangent * H_tangent.x + bitangent * H_tangent.y + N * H_tangent.z);
					vec3 L = normalize(2.0 * dot(V, H) * H - V);

					float NdotL = max(dot(N, L), 0.0);

					if(NdotL > 0.0) {
						// Sample environment at fixed mip level
						// VNDF importance sampling handles the distribution filtering
						vec3 sampleColor = bilinearCubeUV(envMap, L, mipInt);

						// Weight by NdotL for the split-sum approximation
						// VNDF PDF naturally accounts for the visible microfacet distribution
						prefilteredColor += sampleColor * NdotL;
						totalWeight += NdotL;
					}
				}

				if (totalWeight > 0.0) {
					prefilteredColor = prefilteredColor / totalWeight;
				}

				gl_FragColor = vec4(prefilteredColor, 1.0);
			}
		`,blending:Zn,depthTest:!1,depthWrite:!1})}function Yb(e,a,i){const s=new Float32Array(Rr),o=new et(0,1,0);return new On({name:"SphericalGaussianBlur",defines:{n:Rr,CUBEUV_TEXEL_WIDTH:1/a,CUBEUV_TEXEL_HEIGHT:1/i,CUBEUV_MAX_MIP:`${e}.0`},uniforms:{envMap:{value:null},samples:{value:1},weights:{value:s},latitudinal:{value:!1},dTheta:{value:0},mipInt:{value:0},poleAxis:{value:o}},vertexShader:dc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;
			uniform int samples;
			uniform float weights[ n ];
			uniform bool latitudinal;
			uniform float dTheta;
			uniform float mipInt;
			uniform vec3 poleAxis;

			#define ENVMAP_TYPE_CUBE_UV
			#include <cube_uv_reflection_fragment>

			vec3 getSample( float theta, vec3 axis ) {

				float cosTheta = cos( theta );
				// Rodrigues' axis-angle rotation
				vec3 sampleDirection = vOutputDirection * cosTheta
					+ cross( axis, vOutputDirection ) * sin( theta )
					+ axis * dot( axis, vOutputDirection ) * ( 1.0 - cosTheta );

				return bilinearCubeUV( envMap, sampleDirection, mipInt );

			}

			void main() {

				vec3 axis = latitudinal ? poleAxis : cross( poleAxis, vOutputDirection );

				if ( all( equal( axis, vec3( 0.0 ) ) ) ) {

					axis = vec3( vOutputDirection.z, 0.0, - vOutputDirection.x );

				}

				axis = normalize( axis );

				gl_FragColor = vec4( 0.0, 0.0, 0.0, 1.0 );
				gl_FragColor.rgb += weights[ 0 ] * getSample( 0.0, axis );

				for ( int i = 1; i < n; i++ ) {

					if ( i >= samples ) {

						break;

					}

					float theta = dTheta * float( i );
					gl_FragColor.rgb += weights[ i ] * getSample( -1.0 * theta, axis );
					gl_FragColor.rgb += weights[ i ] * getSample( theta, axis );

				}

			}
		`,blending:Zn,depthTest:!1,depthWrite:!1})}function Mm(){return new On({name:"EquirectangularToCubeUV",uniforms:{envMap:{value:null}},vertexShader:dc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			varying vec3 vOutputDirection;

			uniform sampler2D envMap;

			#include <common>

			void main() {

				vec3 outputDirection = normalize( vOutputDirection );
				vec2 uv = equirectUv( outputDirection );

				gl_FragColor = vec4( texture2D ( envMap, uv ).rgb, 1.0 );

			}
		`,blending:Zn,depthTest:!1,depthWrite:!1})}function ym(){return new On({name:"CubemapToCubeUV",uniforms:{envMap:{value:null},flipEnvMap:{value:-1}},vertexShader:dc(),fragmentShader:`

			precision mediump float;
			precision mediump int;

			uniform float flipEnvMap;

			varying vec3 vOutputDirection;

			uniform samplerCube envMap;

			void main() {

				gl_FragColor = textureCube( envMap, vec3( flipEnvMap * vOutputDirection.x, vOutputDirection.yz ) );

			}
		`,blending:Zn,depthTest:!1,depthWrite:!1})}function dc(){return`

		precision mediump float;
		precision mediump int;

		attribute float faceIndex;

		varying vec3 vOutputDirection;

		// RH coordinate system; PMREM face-indexing convention
		vec3 getDirection( vec2 uv, float face ) {

			uv = 2.0 * uv - 1.0;

			vec3 direction = vec3( uv, 1.0 );

			if ( face == 0.0 ) {

				direction = direction.zyx; // ( 1, v, u ) pos x

			} else if ( face == 1.0 ) {

				direction = direction.xzy;
				direction.xz *= -1.0; // ( -u, 1, -v ) pos y

			} else if ( face == 2.0 ) {

				direction.x *= -1.0; // ( -u, v, 1 ) pos z

			} else if ( face == 3.0 ) {

				direction = direction.zyx;
				direction.xz *= -1.0; // ( -1, v, -u ) neg x

			} else if ( face == 4.0 ) {

				direction = direction.xzy;
				direction.xy *= -1.0; // ( -u, -1, v ) neg y

			} else if ( face == 5.0 ) {

				direction.z *= -1.0; // ( u, v, -1 ) neg z

			}

			return direction;

		}

		void main() {

			vOutputDirection = getDirection( uv, faceIndex );
			gl_Position = vec4( position, 1.0 );

		}
	`}function qb(e){let a=new WeakMap,i=null;function s(d){if(d&&d.isTexture){const h=d.mapping,g=h===bo||h===Zl,_=h===Br||h===Fr;if(g||_){let m=a.get(d);const E=m!==void 0?m.texture.pmremVersion:0;if(d.isRenderTargetTexture&&d.pmremVersion!==E)return i===null&&(i=new rd(e)),m=g?i.fromEquirectangular(d,m):i.fromCubemap(d,m),m.texture.pmremVersion=d.pmremVersion,a.set(d,m),m.texture;if(m!==void 0)return m.texture;{const M=d.image;return g&&M&&M.height>0||_&&M&&o(M)?(i===null&&(i=new rd(e)),m=g?i.fromEquirectangular(d):i.fromCubemap(d),m.texture.pmremVersion=d.pmremVersion,a.set(d,m),d.addEventListener("dispose",c),m.texture):null}}}return d}function o(d){let h=0;const g=6;for(let _=0;_<g;_++)d[_]!==void 0&&h++;return h===g}function c(d){const h=d.target;h.removeEventListener("dispose",c);const g=a.get(h);g!==void 0&&(a.delete(h),g.dispose())}function u(){a=new WeakMap,i!==null&&(i.dispose(),i=null)}return{get:s,dispose:u}}function Zb(e){const a={};function i(s){if(a[s]!==void 0)return a[s];const o=e.getExtension(s);return a[s]=o,o}return{has:function(s){return i(s)!==null},init:function(){i("EXT_color_buffer_float"),i("WEBGL_clip_cull_distance"),i("OES_texture_float_linear"),i("EXT_color_buffer_half_float"),i("WEBGL_multisampled_render_to_texture"),i("WEBGL_render_shared_exponent")},get:function(s){const o=i(s);return o===null&&Gl("WebGLRenderer: "+s+" extension not supported."),o}}}function Kb(e,a,i,s){const o={},c=new WeakMap;function u(m){const E=m.target;E.index!==null&&a.remove(E.index);for(const R in E.attributes)a.remove(E.attributes[R]);E.removeEventListener("dispose",u),delete o[E.id];const M=c.get(E);M&&(a.remove(M),c.delete(E)),s.releaseStatesOfGeometry(E),E.isInstancedBufferGeometry===!0&&delete E._maxInstanceCount,i.memory.geometries--}function d(m,E){return o[E.id]===!0||(E.addEventListener("dispose",u),o[E.id]=!0,i.memory.geometries++),E}function h(m){const E=m.attributes;for(const M in E)a.update(E[M],e.ARRAY_BUFFER)}function g(m){const E=[],M=m.index,R=m.attributes.position;let C=0;if(M!==null){const T=M.array;C=M.version;for(let D=0,U=T.length;D<U;D+=3){const L=T[D+0],N=T[D+1],z=T[D+2];E.push(L,N,N,z,z,L)}}else if(R!==void 0){const T=R.array;C=R.version;for(let D=0,U=T.length/3-1;D<U;D+=3){const L=D+0,N=D+1,z=D+2;E.push(L,N,N,z,z,L)}}else return;const S=new(aS(E)?Ug:Dg)(E,1);S.version=C;const v=c.get(m);v&&a.remove(v),c.set(m,S)}function _(m){const E=c.get(m);if(E){const M=m.index;M!==null&&E.version<M.version&&g(m)}else g(m);return c.get(m)}return{get:d,update:h,getWireframeAttribute:_}}function Qb(e,a,i){let s;function o(E){s=E}let c,u;function d(E){c=E.type,u=E.bytesPerElement}function h(E,M){e.drawElements(s,M,c,E*u),i.update(M,s,1)}function g(E,M,R){R!==0&&(e.drawElementsInstanced(s,M,c,E*u,R),i.update(M,s,R))}function _(E,M,R){if(R===0)return;a.get("WEBGL_multi_draw").multiDrawElementsWEBGL(s,M,0,c,E,0,R);let S=0;for(let v=0;v<R;v++)S+=M[v];i.update(S,s,1)}function m(E,M,R,C){if(R===0)return;const S=a.get("WEBGL_multi_draw");if(S===null)for(let v=0;v<E.length;v++)g(E[v]/u,M[v],C[v]);else{S.multiDrawElementsInstancedWEBGL(s,M,0,c,E,0,C,0,R);let v=0;for(let T=0;T<R;T++)v+=M[T]*C[T];i.update(v,s,1)}}this.setMode=o,this.setIndex=d,this.render=h,this.renderInstances=g,this.renderMultiDraw=_,this.renderMultiDrawInstances=m}function Jb(e){const a={geometries:0,textures:0},i={frame:0,calls:0,triangles:0,points:0,lines:0};function s(c,u,d){switch(i.calls++,u){case e.TRIANGLES:i.triangles+=d*(c/3);break;case e.LINES:i.lines+=d*(c/2);break;case e.LINE_STRIP:i.lines+=d*(c-1);break;case e.LINE_LOOP:i.lines+=d*c;break;case e.POINTS:i.points+=d*c;break;default:_n("WebGLInfo: Unknown draw mode:",u);break}}function o(){i.calls=0,i.triangles=0,i.points=0,i.lines=0}return{memory:a,render:i,programs:null,autoReset:!0,reset:o,update:s}}function $b(e,a,i){const s=new WeakMap,o=new qn;function c(u,d,h){const g=u.morphTargetInfluences,_=d.morphAttributes.position||d.morphAttributes.normal||d.morphAttributes.color,m=_!==void 0?_.length:0;let E=s.get(d);if(E===void 0||E.count!==m){let x=function(){z.dispose(),s.delete(d),d.removeEventListener("dispose",x)};E!==void 0&&E.texture.dispose();const M=d.morphAttributes.position!==void 0,R=d.morphAttributes.normal!==void 0,C=d.morphAttributes.color!==void 0,S=d.morphAttributes.position||[],v=d.morphAttributes.normal||[],T=d.morphAttributes.color||[];let D=0;M===!0&&(D=1),R===!0&&(D=2),C===!0&&(D=3);let U=d.attributes.position.count*D,L=1;U>a.maxTextureSize&&(L=Math.ceil(U/a.maxTextureSize),U=a.maxTextureSize);const N=new Float32Array(U*L*4*m),z=new wd(N,U,L,m);z.type=zn,z.needsUpdate=!0;const P=D*4;for(let y=0;y<m;y++){const B=S[y],Z=v[y],j=T[y],W=U*L*4*y;for(let k=0;k<B.count;k++){const G=k*P;M===!0&&(o.fromBufferAttribute(B,k),N[W+G+0]=o.x,N[W+G+1]=o.y,N[W+G+2]=o.z,N[W+G+3]=0),R===!0&&(o.fromBufferAttribute(Z,k),N[W+G+4]=o.x,N[W+G+5]=o.y,N[W+G+6]=o.z,N[W+G+7]=0),C===!0&&(o.fromBufferAttribute(j,k),N[W+G+8]=o.x,N[W+G+9]=o.y,N[W+G+10]=o.z,N[W+G+11]=j.itemSize===4?o.w:1)}}E={count:m,texture:z,size:new Xt(U,L)},s.set(d,E),d.addEventListener("dispose",x)}if(u.isInstancedMesh===!0&&u.morphTexture!==null)h.getUniforms().setValue(e,"morphTexture",u.morphTexture,i);else{let M=0;for(let C=0;C<g.length;C++)M+=g[C];const R=d.morphTargetsRelative?1:1-M;h.getUniforms().setValue(e,"morphTargetBaseInfluence",R),h.getUniforms().setValue(e,"morphTargetInfluences",g)}h.getUniforms().setValue(e,"morphTargetsTexture",E.texture,i),h.getUniforms().setValue(e,"morphTargetsTextureSize",E.size)}return{update:c}}function eA(e,a,i,s){let o=new WeakMap;function c(h){const g=s.render.frame,_=h.geometry,m=a.get(h,_);if(o.get(m)!==g&&(a.update(m),o.set(m,g)),h.isInstancedMesh&&(h.hasEventListener("dispose",d)===!1&&h.addEventListener("dispose",d),o.get(h)!==g&&(i.update(h.instanceMatrix,e.ARRAY_BUFFER),h.instanceColor!==null&&i.update(h.instanceColor,e.ARRAY_BUFFER),o.set(h,g))),h.isSkinnedMesh){const E=h.skeleton;o.get(E)!==g&&(E.update(),o.set(E,g))}return m}function u(){o=new WeakMap}function d(h){const g=h.target;g.removeEventListener("dispose",d),i.remove(g.instanceMatrix),g.instanceColor!==null&&i.remove(g.instanceColor)}return{update:c,dispose:u}}const tA={[Fd]:"LINEAR_TONE_MAPPING",[Bd]:"REINHARD_TONE_MAPPING",[Id]:"CINEON_TONE_MAPPING",[cc]:"ACES_FILMIC_TONE_MAPPING",[Pd]:"AGX_TONE_MAPPING",[Od]:"NEUTRAL_TONE_MAPPING",[Ld]:"CUSTOM_TONE_MAPPING"};function nA(e,a,i,s,o){const c=new xn(a,i,{type:e,depthBuffer:s,stencilBuffer:o}),u=new xn(a,i,{type:Un,depthBuffer:!1,stencilBuffer:!1}),d=new zr;d.setAttribute("position",new xf([-1,3,0,-1,-1,0,3,-1,0],3)),d.setAttribute("uv",new xf([0,2,0,0,2,0],2));const h=new Vv({uniforms:{tDiffuse:{value:null}},vertexShader:`
			precision highp float;

			uniform mat4 modelViewMatrix;
			uniform mat4 projectionMatrix;

			attribute vec3 position;
			attribute vec2 uv;

			varying vec2 vUv;

			void main() {
				vUv = uv;
				gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
			}`,fragmentShader:`
			precision highp float;

			uniform sampler2D tDiffuse;

			varying vec2 vUv;

			#include <tonemapping_pars_fragment>
			#include <colorspace_pars_fragment>

			void main() {
				gl_FragColor = texture2D( tDiffuse, vUv );

				#ifdef LINEAR_TONE_MAPPING
					gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );
				#elif defined( REINHARD_TONE_MAPPING )
					gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );
				#elif defined( CINEON_TONE_MAPPING )
					gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );
				#elif defined( ACES_FILMIC_TONE_MAPPING )
					gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );
				#elif defined( AGX_TONE_MAPPING )
					gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );
				#elif defined( NEUTRAL_TONE_MAPPING )
					gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );
				#elif defined( CUSTOM_TONE_MAPPING )
					gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );
				#endif

				#ifdef SRGB_TRANSFER
					gl_FragColor = sRGBTransferOETF( gl_FragColor );
				#endif
			}`,depthTest:!1,depthWrite:!1}),g=new Oi(d,h),_=new ar(-1,1,1,-1,0,1);let m=null,E=null,M=!1,R,C=null,S=[],v=!1;this.setSize=function(T,D){c.setSize(T,D),u.setSize(T,D);for(let U=0;U<S.length;U++){const L=S[U];L.setSize&&L.setSize(T,D)}},this.setEffects=function(T){S=T,v=S.length>0&&S[0].isRenderPass===!0;const D=c.width,U=c.height;for(let L=0;L<S.length;L++){const N=S[L];N.setSize&&N.setSize(D,U)}},this.begin=function(T,D){if(M||T.toneMapping===Li&&S.length===0)return!1;if(C=D,D!==null){const U=D.width,L=D.height;(c.width!==U||c.height!==L)&&this.setSize(U,L)}return v===!1&&T.setRenderTarget(c),R=T.toneMapping,T.toneMapping=Li,!0},this.hasRenderPass=function(){return v},this.end=function(T,D){T.toneMapping=R,M=!0;let U=c,L=u;for(let N=0;N<S.length;N++){const z=S[N];if(z.enabled!==!1&&(z.render(T,L,U,D),z.needsSwap!==!1)){const P=U;U=L,L=P}}if(m!==T.outputColorSpace||E!==T.toneMapping){m=T.outputColorSpace,E=T.toneMapping,h.defines={},Rn.getTransfer(m)===hn&&(h.defines.SRGB_TRANSFER="");const N=tA[E];N&&(h.defines[N]=""),h.needsUpdate=!0}h.uniforms.tDiffuse.value=U.texture,T.setRenderTarget(C),T.render(g,_),C=null,M=!1},this.isCompositing=function(){return M},this.dispose=function(){c.dispose(),u.dispose(),d.dispose(),h.dispose()}}const Qg=new qi,sd=new Ir(1,1),Jg=new wd,$g=new Ng,e_=new wg,bm=[],Am=[],Rm=new Float32Array(16),Cm=new Float32Array(9),Um=new Float32Array(4);function ws(e,a,i){const s=e[0];if(s<=0||s>0)return e;const o=a*i;let c=bm[o];if(c===void 0&&(c=new Float32Array(o),bm[o]=c),a!==0){s.toArray(c,0);for(let u=1,d=0;u!==a;++u)d+=i,e[u].toArray(c,d)}return c}function Xn(e,a){if(e.length!==a.length)return!1;for(let i=0,s=e.length;i<s;i++)if(e[i]!==a[i])return!1;return!0}function Wn(e,a){for(let i=0,s=a.length;i<s;i++)e[i]=a[i]}function hc(e,a){let i=Am[a];i===void 0&&(i=new Int32Array(a),Am[a]=i);for(let s=0;s!==a;++s)i[s]=e.allocateTextureUnit();return i}function iA(e,a){const i=this.cache;i[0]!==a&&(e.uniform1f(this.addr,a),i[0]=a)}function aA(e,a){const i=this.cache;if(a.x!==void 0)(i[0]!==a.x||i[1]!==a.y)&&(e.uniform2f(this.addr,a.x,a.y),i[0]=a.x,i[1]=a.y);else{if(Xn(i,a))return;e.uniform2fv(this.addr,a),Wn(i,a)}}function rA(e,a){const i=this.cache;if(a.x!==void 0)(i[0]!==a.x||i[1]!==a.y||i[2]!==a.z)&&(e.uniform3f(this.addr,a.x,a.y,a.z),i[0]=a.x,i[1]=a.y,i[2]=a.z);else if(a.r!==void 0)(i[0]!==a.r||i[1]!==a.g||i[2]!==a.b)&&(e.uniform3f(this.addr,a.r,a.g,a.b),i[0]=a.r,i[1]=a.g,i[2]=a.b);else{if(Xn(i,a))return;e.uniform3fv(this.addr,a),Wn(i,a)}}function sA(e,a){const i=this.cache;if(a.x!==void 0)(i[0]!==a.x||i[1]!==a.y||i[2]!==a.z||i[3]!==a.w)&&(e.uniform4f(this.addr,a.x,a.y,a.z,a.w),i[0]=a.x,i[1]=a.y,i[2]=a.z,i[3]=a.w);else{if(Xn(i,a))return;e.uniform4fv(this.addr,a),Wn(i,a)}}function oA(e,a){const i=this.cache,s=a.elements;if(s===void 0){if(Xn(i,a))return;e.uniformMatrix2fv(this.addr,!1,a),Wn(i,a)}else{if(Xn(i,s))return;Um.set(s),e.uniformMatrix2fv(this.addr,!1,Um),Wn(i,s)}}function lA(e,a){const i=this.cache,s=a.elements;if(s===void 0){if(Xn(i,a))return;e.uniformMatrix3fv(this.addr,!1,a),Wn(i,a)}else{if(Xn(i,s))return;Cm.set(s),e.uniformMatrix3fv(this.addr,!1,Cm),Wn(i,s)}}function cA(e,a){const i=this.cache,s=a.elements;if(s===void 0){if(Xn(i,a))return;e.uniformMatrix4fv(this.addr,!1,a),Wn(i,a)}else{if(Xn(i,s))return;Rm.set(s),e.uniformMatrix4fv(this.addr,!1,Rm),Wn(i,s)}}function uA(e,a){const i=this.cache;i[0]!==a&&(e.uniform1i(this.addr,a),i[0]=a)}function fA(e,a){const i=this.cache;if(a.x!==void 0)(i[0]!==a.x||i[1]!==a.y)&&(e.uniform2i(this.addr,a.x,a.y),i[0]=a.x,i[1]=a.y);else{if(Xn(i,a))return;e.uniform2iv(this.addr,a),Wn(i,a)}}function dA(e,a){const i=this.cache;if(a.x!==void 0)(i[0]!==a.x||i[1]!==a.y||i[2]!==a.z)&&(e.uniform3i(this.addr,a.x,a.y,a.z),i[0]=a.x,i[1]=a.y,i[2]=a.z);else{if(Xn(i,a))return;e.uniform3iv(this.addr,a),Wn(i,a)}}function hA(e,a){const i=this.cache;if(a.x!==void 0)(i[0]!==a.x||i[1]!==a.y||i[2]!==a.z||i[3]!==a.w)&&(e.uniform4i(this.addr,a.x,a.y,a.z,a.w),i[0]=a.x,i[1]=a.y,i[2]=a.z,i[3]=a.w);else{if(Xn(i,a))return;e.uniform4iv(this.addr,a),Wn(i,a)}}function pA(e,a){const i=this.cache;i[0]!==a&&(e.uniform1ui(this.addr,a),i[0]=a)}function mA(e,a){const i=this.cache;if(a.x!==void 0)(i[0]!==a.x||i[1]!==a.y)&&(e.uniform2ui(this.addr,a.x,a.y),i[0]=a.x,i[1]=a.y);else{if(Xn(i,a))return;e.uniform2uiv(this.addr,a),Wn(i,a)}}function vA(e,a){const i=this.cache;if(a.x!==void 0)(i[0]!==a.x||i[1]!==a.y||i[2]!==a.z)&&(e.uniform3ui(this.addr,a.x,a.y,a.z),i[0]=a.x,i[1]=a.y,i[2]=a.z);else{if(Xn(i,a))return;e.uniform3uiv(this.addr,a),Wn(i,a)}}function gA(e,a){const i=this.cache;if(a.x!==void 0)(i[0]!==a.x||i[1]!==a.y||i[2]!==a.z||i[3]!==a.w)&&(e.uniform4ui(this.addr,a.x,a.y,a.z,a.w),i[0]=a.x,i[1]=a.y,i[2]=a.z,i[3]=a.w);else{if(Xn(i,a))return;e.uniform4uiv(this.addr,a),Wn(i,a)}}function _A(e,a,i){const s=this.cache,o=i.allocateTextureUnit();s[0]!==o&&(e.uniform1i(this.addr,o),s[0]=o);let c;this.type===e.SAMPLER_2D_SHADOW?(sd.compareFunction=i.isReversedDepthBuffer()?ic:ac,c=sd):c=Qg,i.setTexture2D(a||c,o)}function EA(e,a,i){const s=this.cache,o=i.allocateTextureUnit();s[0]!==o&&(e.uniform1i(this.addr,o),s[0]=o),i.setTexture3D(a||$g,o)}function SA(e,a,i){const s=this.cache,o=i.allocateTextureUnit();s[0]!==o&&(e.uniform1i(this.addr,o),s[0]=o),i.setTextureCube(a||e_,o)}function xA(e,a,i){const s=this.cache,o=i.allocateTextureUnit();s[0]!==o&&(e.uniform1i(this.addr,o),s[0]=o),i.setTexture2DArray(a||Jg,o)}function TA(e){switch(e){case 5126:return iA;case 35664:return aA;case 35665:return rA;case 35666:return sA;case 35674:return oA;case 35675:return lA;case 35676:return cA;case 5124:case 35670:return uA;case 35667:case 35671:return fA;case 35668:case 35672:return dA;case 35669:case 35673:return hA;case 5125:return pA;case 36294:return mA;case 36295:return vA;case 36296:return gA;case 35678:case 36198:case 36298:case 36306:case 35682:return _A;case 35679:case 36299:case 36307:return EA;case 35680:case 36300:case 36308:case 36293:return SA;case 36289:case 36303:case 36311:case 36292:return xA}}function MA(e,a){e.uniform1fv(this.addr,a)}function yA(e,a){const i=ws(a,this.size,2);e.uniform2fv(this.addr,i)}function bA(e,a){const i=ws(a,this.size,3);e.uniform3fv(this.addr,i)}function AA(e,a){const i=ws(a,this.size,4);e.uniform4fv(this.addr,i)}function RA(e,a){const i=ws(a,this.size,4);e.uniformMatrix2fv(this.addr,!1,i)}function CA(e,a){const i=ws(a,this.size,9);e.uniformMatrix3fv(this.addr,!1,i)}function UA(e,a){const i=ws(a,this.size,16);e.uniformMatrix4fv(this.addr,!1,i)}function DA(e,a){e.uniform1iv(this.addr,a)}function wA(e,a){e.uniform2iv(this.addr,a)}function NA(e,a){e.uniform3iv(this.addr,a)}function LA(e,a){e.uniform4iv(this.addr,a)}function OA(e,a){e.uniform1uiv(this.addr,a)}function PA(e,a){e.uniform2uiv(this.addr,a)}function IA(e,a){e.uniform3uiv(this.addr,a)}function BA(e,a){e.uniform4uiv(this.addr,a)}function FA(e,a,i){const s=this.cache,o=a.length,c=hc(i,o);Xn(s,c)||(e.uniform1iv(this.addr,c),Wn(s,c));let u;this.type===e.SAMPLER_2D_SHADOW?u=sd:u=Qg;for(let d=0;d!==o;++d)i.setTexture2D(a[d]||u,c[d])}function HA(e,a,i){const s=this.cache,o=a.length,c=hc(i,o);Xn(s,c)||(e.uniform1iv(this.addr,c),Wn(s,c));for(let u=0;u!==o;++u)i.setTexture3D(a[u]||$g,c[u])}function zA(e,a,i){const s=this.cache,o=a.length,c=hc(i,o);Xn(s,c)||(e.uniform1iv(this.addr,c),Wn(s,c));for(let u=0;u!==o;++u)i.setTextureCube(a[u]||e_,c[u])}function GA(e,a,i){const s=this.cache,o=a.length,c=hc(i,o);Xn(s,c)||(e.uniform1iv(this.addr,c),Wn(s,c));for(let u=0;u!==o;++u)i.setTexture2DArray(a[u]||Jg,c[u])}function VA(e){switch(e){case 5126:return MA;case 35664:return yA;case 35665:return bA;case 35666:return AA;case 35674:return RA;case 35675:return CA;case 35676:return UA;case 5124:case 35670:return DA;case 35667:case 35671:return wA;case 35668:case 35672:return NA;case 35669:case 35673:return LA;case 5125:return OA;case 36294:return PA;case 36295:return IA;case 36296:return BA;case 35678:case 36198:case 36298:case 36306:case 35682:return FA;case 35679:case 36299:case 36307:return HA;case 35680:case 36300:case 36308:case 36293:return zA;case 36289:case 36303:case 36311:case 36292:return GA}}class XA{constructor(a,i,s){this.id=a,this.addr=s,this.cache=[],this.type=i.type,this.setValue=TA(i.type)}}class WA{constructor(a,i,s){this.id=a,this.addr=s,this.cache=[],this.type=i.type,this.size=i.size,this.setValue=VA(i.type)}}class kA{constructor(a){this.id=a,this.seq=[],this.map={}}setValue(a,i,s){const o=this.seq;for(let c=0,u=o.length;c!==u;++c){const d=o[c];d.setValue(a,i[d.id],s)}}}const Gu=/(\w+)(\])?(\[|\.)?/g;function Dm(e,a){e.seq.push(a),e.map[a.id]=a}function jA(e,a,i){const s=e.name,o=s.length;for(Gu.lastIndex=0;;){const c=Gu.exec(s),u=Gu.lastIndex;let d=c[1];const h=c[2]==="]",g=c[3];if(h&&(d=d|0),g===void 0||g==="["&&u+2===o){Dm(i,g===void 0?new XA(d,e,a):new WA(d,e,a));break}else{let m=i.map[d];m===void 0&&(m=new kA(d),Dm(i,m)),i=m}}}class Bl{constructor(a,i){this.seq=[],this.map={};const s=a.getProgramParameter(i,a.ACTIVE_UNIFORMS);for(let u=0;u<s;++u){const d=a.getActiveUniform(i,u),h=a.getUniformLocation(i,d.name);jA(d,h,this)}const o=[],c=[];for(const u of this.seq)u.type===a.SAMPLER_2D_SHADOW||u.type===a.SAMPLER_CUBE_SHADOW||u.type===a.SAMPLER_2D_ARRAY_SHADOW?o.push(u):c.push(u);o.length>0&&(this.seq=o.concat(c))}setValue(a,i,s,o){const c=this.map[i];c!==void 0&&c.setValue(a,s,o)}setOptional(a,i,s){const o=i[s];o!==void 0&&this.setValue(a,s,o)}static upload(a,i,s,o){for(let c=0,u=i.length;c!==u;++c){const d=i[c],h=s[d.id];h.needsUpdate!==!1&&d.setValue(a,h.value,o)}}static seqWithValue(a,i){const s=[];for(let o=0,c=a.length;o!==c;++o){const u=a[o];u.id in i&&s.push(u)}return s}}function wm(e,a,i){const s=e.createShader(a);return e.shaderSource(s,i),e.compileShader(s),s}const YA=37297;let qA=0;function ZA(e,a){const i=e.split(`
`),s=[],o=Math.max(a-6,0),c=Math.min(a+6,i.length);for(let u=o;u<c;u++){const d=u+1;s.push(`${d===a?">":" "} ${d}: ${i[u]}`)}return s.join(`
`)}const Nm=new Yt;function KA(e){Rn._getMatrix(Nm,Rn.workingColorSpace,e);const a=`mat3( ${Nm.elements.map(i=>i.toFixed(4))} )`;switch(Rn.getTransfer(e)){case Hd:return[a,"LinearTransferOETF"];case hn:return[a,"sRGBTransferOETF"];default:return dn("WebGLProgram: Unsupported color space: ",e),[a,"LinearTransferOETF"]}}function Lm(e,a,i){const s=e.getShaderParameter(a,e.COMPILE_STATUS),c=(e.getShaderInfoLog(a)||"").trim();if(s&&c==="")return"";const u=/ERROR: 0:(\d+)/.exec(c);if(u){const d=parseInt(u[1]);return i.toUpperCase()+`

`+c+`

`+ZA(e.getShaderSource(a),d)}else return c}function QA(e,a){const i=KA(a);return[`vec4 ${e}( vec4 value ) {`,`	return ${i[1]}( vec4( value.rgb * ${i[0]}, value.a ) );`,"}"].join(`
`)}const JA={[Fd]:"Linear",[Bd]:"Reinhard",[Id]:"Cineon",[cc]:"ACESFilmic",[Pd]:"AgX",[Od]:"Neutral",[Ld]:"Custom"};function $A(e,a){const i=JA[a];return i===void 0?(dn("WebGLProgram: Unsupported toneMapping:",a),"vec3 "+e+"( vec3 color ) { return LinearToneMapping( color ); }"):"vec3 "+e+"( vec3 color ) { return "+i+"ToneMapping( color ); }"}const Sl=new et;function eR(){Rn.getLuminanceCoefficients(Sl);const e=Sl.x.toFixed(4),a=Sl.y.toFixed(4),i=Sl.z.toFixed(4);return["float luminance( const in vec3 rgb ) {",`	const vec3 weights = vec3( ${e}, ${a}, ${i} );`,"	return dot( weights, rgb );","}"].join(`
`)}function tR(e){return[e.extensionClipCullDistance?"#extension GL_ANGLE_clip_cull_distance : require":"",e.extensionMultiDraw?"#extension GL_ANGLE_multi_draw : require":""].filter(mo).join(`
`)}function nR(e){const a=[];for(const i in e){const s=e[i];s!==!1&&a.push("#define "+i+" "+s)}return a.join(`
`)}function iR(e,a){const i={},s=e.getProgramParameter(a,e.ACTIVE_ATTRIBUTES);for(let o=0;o<s;o++){const c=e.getActiveAttrib(a,o),u=c.name;let d=1;c.type===e.FLOAT_MAT2&&(d=2),c.type===e.FLOAT_MAT3&&(d=3),c.type===e.FLOAT_MAT4&&(d=4),i[u]={type:c.type,location:e.getAttribLocation(a,u),locationSize:d}}return i}function mo(e){return e!==""}function Om(e,a){const i=a.numSpotLightShadows+a.numSpotLightMaps-a.numSpotLightShadowsWithMaps;return e.replace(/NUM_DIR_LIGHTS/g,a.numDirLights).replace(/NUM_SPOT_LIGHTS/g,a.numSpotLights).replace(/NUM_SPOT_LIGHT_MAPS/g,a.numSpotLightMaps).replace(/NUM_SPOT_LIGHT_COORDS/g,i).replace(/NUM_RECT_AREA_LIGHTS/g,a.numRectAreaLights).replace(/NUM_POINT_LIGHTS/g,a.numPointLights).replace(/NUM_HEMI_LIGHTS/g,a.numHemiLights).replace(/NUM_DIR_LIGHT_SHADOWS/g,a.numDirLightShadows).replace(/NUM_SPOT_LIGHT_SHADOWS_WITH_MAPS/g,a.numSpotLightShadowsWithMaps).replace(/NUM_SPOT_LIGHT_SHADOWS/g,a.numSpotLightShadows).replace(/NUM_POINT_LIGHT_SHADOWS/g,a.numPointLightShadows)}function Pm(e,a){return e.replace(/NUM_CLIPPING_PLANES/g,a.numClippingPlanes).replace(/UNION_CLIPPING_PLANES/g,a.numClippingPlanes-a.numClipIntersection)}const aR=/^[ \t]*#include +<([\w\d./]+)>/gm;function od(e){return e.replace(aR,sR)}const rR=new Map;function sR(e,a){let i=wt[a];if(i===void 0){const s=rR.get(a);if(s!==void 0)i=wt[s],dn('WebGLRenderer: Shader chunk "%s" has been deprecated. Use "%s" instead.',a,s);else throw new Error("Can not resolve #include <"+a+">")}return od(i)}const oR=/#pragma unroll_loop_start\s+for\s*\(\s*int\s+i\s*=\s*(\d+)\s*;\s*i\s*<\s*(\d+)\s*;\s*i\s*\+\+\s*\)\s*{([\s\S]+?)}\s+#pragma unroll_loop_end/g;function Im(e){return e.replace(oR,lR)}function lR(e,a,i,s){let o="";for(let c=parseInt(a);c<parseInt(i);c++)o+=s.replace(/\[\s*i\s*\]/g,"[ "+c+" ]").replace(/UNROLLED_LOOP_INDEX/g,c);return o}function Bm(e){let a=`precision ${e.precision} float;
	precision ${e.precision} int;
	precision ${e.precision} sampler2D;
	precision ${e.precision} samplerCube;
	precision ${e.precision} sampler3D;
	precision ${e.precision} sampler2DArray;
	precision ${e.precision} sampler2DShadow;
	precision ${e.precision} samplerCubeShadow;
	precision ${e.precision} sampler2DArrayShadow;
	precision ${e.precision} isampler2D;
	precision ${e.precision} isampler3D;
	precision ${e.precision} isamplerCube;
	precision ${e.precision} isampler2DArray;
	precision ${e.precision} usampler2D;
	precision ${e.precision} usampler3D;
	precision ${e.precision} usamplerCube;
	precision ${e.precision} usampler2DArray;
	`;return e.precision==="highp"?a+=`
#define HIGH_PRECISION`:e.precision==="mediump"?a+=`
#define MEDIUM_PRECISION`:e.precision==="lowp"&&(a+=`
#define LOW_PRECISION`),a}const cR={[Ms]:"SHADOWMAP_TYPE_PCF",[Ur]:"SHADOWMAP_TYPE_VSM"};function uR(e){return cR[e.shadowMapType]||"SHADOWMAP_TYPE_BASIC"}const fR={[Br]:"ENVMAP_TYPE_CUBE",[Fr]:"ENVMAP_TYPE_CUBE",[Oo]:"ENVMAP_TYPE_CUBE_UV"};function dR(e){return e.envMap===!1?"ENVMAP_TYPE_CUBE":fR[e.envMapMode]||"ENVMAP_TYPE_CUBE"}const hR={[Fr]:"ENVMAP_MODE_REFRACTION"};function pR(e){return e.envMap===!1?"ENVMAP_MODE_REFLECTION":hR[e.envMapMode]||"ENVMAP_MODE_REFLECTION"}const mR={[Pg]:"ENVMAP_BLENDING_MULTIPLY",[Og]:"ENVMAP_BLENDING_MIX",[Lg]:"ENVMAP_BLENDING_ADD"};function vR(e){return e.envMap===!1?"ENVMAP_BLENDING_NONE":mR[e.combine]||"ENVMAP_BLENDING_NONE"}function gR(e){const a=e.envMapCubeUVHeight;if(a===null)return null;const i=Math.log2(a)-2,s=1/a;return{texelWidth:1/(3*Math.max(Math.pow(2,i),112)),texelHeight:s,maxMip:i}}function _R(e,a,i,s){const o=e.getContext(),c=i.defines;let u=i.vertexShader,d=i.fragmentShader;const h=uR(i),g=dR(i),_=pR(i),m=vR(i),E=gR(i),M=tR(i),R=nR(c),C=o.createProgram();let S,v,T=i.glslVersion?"#version "+i.glslVersion+`
`:"";i.isRawShaderMaterial?(S=["#define SHADER_TYPE "+i.shaderType,"#define SHADER_NAME "+i.shaderName,R].filter(mo).join(`
`),S.length>0&&(S+=`
`),v=["#define SHADER_TYPE "+i.shaderType,"#define SHADER_NAME "+i.shaderName,R].filter(mo).join(`
`),v.length>0&&(v+=`
`)):(S=[Bm(i),"#define SHADER_TYPE "+i.shaderType,"#define SHADER_NAME "+i.shaderName,R,i.extensionClipCullDistance?"#define USE_CLIP_DISTANCE":"",i.batching?"#define USE_BATCHING":"",i.batchingColor?"#define USE_BATCHING_COLOR":"",i.instancing?"#define USE_INSTANCING":"",i.instancingColor?"#define USE_INSTANCING_COLOR":"",i.instancingMorph?"#define USE_INSTANCING_MORPH":"",i.useFog&&i.fog?"#define USE_FOG":"",i.useFog&&i.fogExp2?"#define FOG_EXP2":"",i.map?"#define USE_MAP":"",i.envMap?"#define USE_ENVMAP":"",i.envMap?"#define "+_:"",i.lightMap?"#define USE_LIGHTMAP":"",i.aoMap?"#define USE_AOMAP":"",i.bumpMap?"#define USE_BUMPMAP":"",i.normalMap?"#define USE_NORMALMAP":"",i.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",i.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",i.displacementMap?"#define USE_DISPLACEMENTMAP":"",i.emissiveMap?"#define USE_EMISSIVEMAP":"",i.anisotropy?"#define USE_ANISOTROPY":"",i.anisotropyMap?"#define USE_ANISOTROPYMAP":"",i.clearcoatMap?"#define USE_CLEARCOATMAP":"",i.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",i.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",i.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",i.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",i.specularMap?"#define USE_SPECULARMAP":"",i.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",i.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",i.roughnessMap?"#define USE_ROUGHNESSMAP":"",i.metalnessMap?"#define USE_METALNESSMAP":"",i.alphaMap?"#define USE_ALPHAMAP":"",i.alphaHash?"#define USE_ALPHAHASH":"",i.transmission?"#define USE_TRANSMISSION":"",i.transmissionMap?"#define USE_TRANSMISSIONMAP":"",i.thicknessMap?"#define USE_THICKNESSMAP":"",i.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",i.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",i.mapUv?"#define MAP_UV "+i.mapUv:"",i.alphaMapUv?"#define ALPHAMAP_UV "+i.alphaMapUv:"",i.lightMapUv?"#define LIGHTMAP_UV "+i.lightMapUv:"",i.aoMapUv?"#define AOMAP_UV "+i.aoMapUv:"",i.emissiveMapUv?"#define EMISSIVEMAP_UV "+i.emissiveMapUv:"",i.bumpMapUv?"#define BUMPMAP_UV "+i.bumpMapUv:"",i.normalMapUv?"#define NORMALMAP_UV "+i.normalMapUv:"",i.displacementMapUv?"#define DISPLACEMENTMAP_UV "+i.displacementMapUv:"",i.metalnessMapUv?"#define METALNESSMAP_UV "+i.metalnessMapUv:"",i.roughnessMapUv?"#define ROUGHNESSMAP_UV "+i.roughnessMapUv:"",i.anisotropyMapUv?"#define ANISOTROPYMAP_UV "+i.anisotropyMapUv:"",i.clearcoatMapUv?"#define CLEARCOATMAP_UV "+i.clearcoatMapUv:"",i.clearcoatNormalMapUv?"#define CLEARCOAT_NORMALMAP_UV "+i.clearcoatNormalMapUv:"",i.clearcoatRoughnessMapUv?"#define CLEARCOAT_ROUGHNESSMAP_UV "+i.clearcoatRoughnessMapUv:"",i.iridescenceMapUv?"#define IRIDESCENCEMAP_UV "+i.iridescenceMapUv:"",i.iridescenceThicknessMapUv?"#define IRIDESCENCE_THICKNESSMAP_UV "+i.iridescenceThicknessMapUv:"",i.sheenColorMapUv?"#define SHEEN_COLORMAP_UV "+i.sheenColorMapUv:"",i.sheenRoughnessMapUv?"#define SHEEN_ROUGHNESSMAP_UV "+i.sheenRoughnessMapUv:"",i.specularMapUv?"#define SPECULARMAP_UV "+i.specularMapUv:"",i.specularColorMapUv?"#define SPECULAR_COLORMAP_UV "+i.specularColorMapUv:"",i.specularIntensityMapUv?"#define SPECULAR_INTENSITYMAP_UV "+i.specularIntensityMapUv:"",i.transmissionMapUv?"#define TRANSMISSIONMAP_UV "+i.transmissionMapUv:"",i.thicknessMapUv?"#define THICKNESSMAP_UV "+i.thicknessMapUv:"",i.vertexTangents&&i.flatShading===!1?"#define USE_TANGENT":"",i.vertexColors?"#define USE_COLOR":"",i.vertexAlphas?"#define USE_COLOR_ALPHA":"",i.vertexUv1s?"#define USE_UV1":"",i.vertexUv2s?"#define USE_UV2":"",i.vertexUv3s?"#define USE_UV3":"",i.pointsUvs?"#define USE_POINTS_UV":"",i.flatShading?"#define FLAT_SHADED":"",i.skinning?"#define USE_SKINNING":"",i.morphTargets?"#define USE_MORPHTARGETS":"",i.morphNormals&&i.flatShading===!1?"#define USE_MORPHNORMALS":"",i.morphColors?"#define USE_MORPHCOLORS":"",i.morphTargetsCount>0?"#define MORPHTARGETS_TEXTURE_STRIDE "+i.morphTextureStride:"",i.morphTargetsCount>0?"#define MORPHTARGETS_COUNT "+i.morphTargetsCount:"",i.doubleSided?"#define DOUBLE_SIDED":"",i.flipSided?"#define FLIP_SIDED":"",i.shadowMapEnabled?"#define USE_SHADOWMAP":"",i.shadowMapEnabled?"#define "+h:"",i.sizeAttenuation?"#define USE_SIZEATTENUATION":"",i.numLightProbes>0?"#define USE_LIGHT_PROBES":"",i.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",i.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 modelMatrix;","uniform mat4 modelViewMatrix;","uniform mat4 projectionMatrix;","uniform mat4 viewMatrix;","uniform mat3 normalMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;","#ifdef USE_INSTANCING","	attribute mat4 instanceMatrix;","#endif","#ifdef USE_INSTANCING_COLOR","	attribute vec3 instanceColor;","#endif","#ifdef USE_INSTANCING_MORPH","	uniform sampler2D morphTexture;","#endif","attribute vec3 position;","attribute vec3 normal;","attribute vec2 uv;","#ifdef USE_UV1","	attribute vec2 uv1;","#endif","#ifdef USE_UV2","	attribute vec2 uv2;","#endif","#ifdef USE_UV3","	attribute vec2 uv3;","#endif","#ifdef USE_TANGENT","	attribute vec4 tangent;","#endif","#if defined( USE_COLOR_ALPHA )","	attribute vec4 color;","#elif defined( USE_COLOR )","	attribute vec3 color;","#endif","#ifdef USE_SKINNING","	attribute vec4 skinIndex;","	attribute vec4 skinWeight;","#endif",`
`].filter(mo).join(`
`),v=[Bm(i),"#define SHADER_TYPE "+i.shaderType,"#define SHADER_NAME "+i.shaderName,R,i.useFog&&i.fog?"#define USE_FOG":"",i.useFog&&i.fogExp2?"#define FOG_EXP2":"",i.alphaToCoverage?"#define ALPHA_TO_COVERAGE":"",i.map?"#define USE_MAP":"",i.matcap?"#define USE_MATCAP":"",i.envMap?"#define USE_ENVMAP":"",i.envMap?"#define "+g:"",i.envMap?"#define "+_:"",i.envMap?"#define "+m:"",E?"#define CUBEUV_TEXEL_WIDTH "+E.texelWidth:"",E?"#define CUBEUV_TEXEL_HEIGHT "+E.texelHeight:"",E?"#define CUBEUV_MAX_MIP "+E.maxMip+".0":"",i.lightMap?"#define USE_LIGHTMAP":"",i.aoMap?"#define USE_AOMAP":"",i.bumpMap?"#define USE_BUMPMAP":"",i.normalMap?"#define USE_NORMALMAP":"",i.normalMapObjectSpace?"#define USE_NORMALMAP_OBJECTSPACE":"",i.normalMapTangentSpace?"#define USE_NORMALMAP_TANGENTSPACE":"",i.emissiveMap?"#define USE_EMISSIVEMAP":"",i.anisotropy?"#define USE_ANISOTROPY":"",i.anisotropyMap?"#define USE_ANISOTROPYMAP":"",i.clearcoat?"#define USE_CLEARCOAT":"",i.clearcoatMap?"#define USE_CLEARCOATMAP":"",i.clearcoatRoughnessMap?"#define USE_CLEARCOAT_ROUGHNESSMAP":"",i.clearcoatNormalMap?"#define USE_CLEARCOAT_NORMALMAP":"",i.dispersion?"#define USE_DISPERSION":"",i.iridescence?"#define USE_IRIDESCENCE":"",i.iridescenceMap?"#define USE_IRIDESCENCEMAP":"",i.iridescenceThicknessMap?"#define USE_IRIDESCENCE_THICKNESSMAP":"",i.specularMap?"#define USE_SPECULARMAP":"",i.specularColorMap?"#define USE_SPECULAR_COLORMAP":"",i.specularIntensityMap?"#define USE_SPECULAR_INTENSITYMAP":"",i.roughnessMap?"#define USE_ROUGHNESSMAP":"",i.metalnessMap?"#define USE_METALNESSMAP":"",i.alphaMap?"#define USE_ALPHAMAP":"",i.alphaTest?"#define USE_ALPHATEST":"",i.alphaHash?"#define USE_ALPHAHASH":"",i.sheen?"#define USE_SHEEN":"",i.sheenColorMap?"#define USE_SHEEN_COLORMAP":"",i.sheenRoughnessMap?"#define USE_SHEEN_ROUGHNESSMAP":"",i.transmission?"#define USE_TRANSMISSION":"",i.transmissionMap?"#define USE_TRANSMISSIONMAP":"",i.thicknessMap?"#define USE_THICKNESSMAP":"",i.vertexTangents&&i.flatShading===!1?"#define USE_TANGENT":"",i.vertexColors||i.instancingColor||i.batchingColor?"#define USE_COLOR":"",i.vertexAlphas?"#define USE_COLOR_ALPHA":"",i.vertexUv1s?"#define USE_UV1":"",i.vertexUv2s?"#define USE_UV2":"",i.vertexUv3s?"#define USE_UV3":"",i.pointsUvs?"#define USE_POINTS_UV":"",i.gradientMap?"#define USE_GRADIENTMAP":"",i.flatShading?"#define FLAT_SHADED":"",i.doubleSided?"#define DOUBLE_SIDED":"",i.flipSided?"#define FLIP_SIDED":"",i.shadowMapEnabled?"#define USE_SHADOWMAP":"",i.shadowMapEnabled?"#define "+h:"",i.premultipliedAlpha?"#define PREMULTIPLIED_ALPHA":"",i.numLightProbes>0?"#define USE_LIGHT_PROBES":"",i.decodeVideoTexture?"#define DECODE_VIDEO_TEXTURE":"",i.decodeVideoTextureEmissive?"#define DECODE_VIDEO_TEXTURE_EMISSIVE":"",i.logarithmicDepthBuffer?"#define USE_LOGARITHMIC_DEPTH_BUFFER":"",i.reversedDepthBuffer?"#define USE_REVERSED_DEPTH_BUFFER":"","uniform mat4 viewMatrix;","uniform vec3 cameraPosition;","uniform bool isOrthographic;",i.toneMapping!==Li?"#define TONE_MAPPING":"",i.toneMapping!==Li?wt.tonemapping_pars_fragment:"",i.toneMapping!==Li?$A("toneMapping",i.toneMapping):"",i.dithering?"#define DITHERING":"",i.opaque?"#define OPAQUE":"",wt.colorspace_pars_fragment,QA("linearToOutputTexel",i.outputColorSpace),eR(),i.useDepthPacking?"#define DEPTH_PACKING "+i.depthPacking:"",`
`].filter(mo).join(`
`)),u=od(u),u=Om(u,i),u=Pm(u,i),d=od(d),d=Om(d,i),d=Pm(d,i),u=Im(u),d=Im(d),i.isRawShaderMaterial!==!0&&(T=`#version 300 es
`,S=[M,"#define attribute in","#define varying out","#define texture2D texture"].join(`
`)+`
`+S,v=["#define varying in",i.glslVersion===id?"":"layout(location = 0) out highp vec4 pc_fragColor;",i.glslVersion===id?"":"#define gl_FragColor pc_fragColor","#define gl_FragDepthEXT gl_FragDepth","#define texture2D texture","#define textureCube texture","#define texture2DProj textureProj","#define texture2DLodEXT textureLod","#define texture2DProjLodEXT textureProjLod","#define textureCubeLodEXT textureLod","#define texture2DGradEXT textureGrad","#define texture2DProjGradEXT textureProjGrad","#define textureCubeGradEXT textureGrad"].join(`
`)+`
`+v);const D=T+S+u,U=T+v+d,L=wm(o,o.VERTEX_SHADER,D),N=wm(o,o.FRAGMENT_SHADER,U);o.attachShader(C,L),o.attachShader(C,N),i.index0AttributeName!==void 0?o.bindAttribLocation(C,0,i.index0AttributeName):i.morphTargets===!0&&o.bindAttribLocation(C,0,"position"),o.linkProgram(C);function z(B){if(e.debug.checkShaderErrors){const Z=o.getProgramInfoLog(C)||"",j=o.getShaderInfoLog(L)||"",W=o.getShaderInfoLog(N)||"",k=Z.trim(),G=j.trim(),q=W.trim();let re=!0,fe=!0;if(o.getProgramParameter(C,o.LINK_STATUS)===!1)if(re=!1,typeof e.debug.onShaderError=="function")e.debug.onShaderError(o,C,L,N);else{const pe=Lm(o,L,"vertex"),_e=Lm(o,N,"fragment");_n("THREE.WebGLProgram: Shader Error "+o.getError()+" - VALIDATE_STATUS "+o.getProgramParameter(C,o.VALIDATE_STATUS)+`

Material Name: `+B.name+`
Material Type: `+B.type+`

Program Info Log: `+k+`
`+pe+`
`+_e)}else k!==""?dn("WebGLProgram: Program Info Log:",k):(G===""||q==="")&&(fe=!1);fe&&(B.diagnostics={runnable:re,programLog:k,vertexShader:{log:G,prefix:S},fragmentShader:{log:q,prefix:v}})}o.deleteShader(L),o.deleteShader(N),P=new Bl(o,C),x=iR(o,C)}let P;this.getUniforms=function(){return P===void 0&&z(this),P};let x;this.getAttributes=function(){return x===void 0&&z(this),x};let y=i.rendererExtensionParallelShaderCompile===!1;return this.isReady=function(){return y===!1&&(y=o.getProgramParameter(C,YA)),y},this.destroy=function(){s.releaseStatesOfProgram(this),o.deleteProgram(C),this.program=void 0},this.type=i.shaderType,this.name=i.shaderName,this.id=qA++,this.cacheKey=a,this.usedTimes=1,this.program=C,this.vertexShader=L,this.fragmentShader=N,this}let ER=0;class SR{constructor(){this.shaderCache=new Map,this.materialCache=new Map}update(a){const i=a.vertexShader,s=a.fragmentShader,o=this._getShaderStage(i),c=this._getShaderStage(s),u=this._getShaderCacheForMaterial(a);return u.has(o)===!1&&(u.add(o),o.usedTimes++),u.has(c)===!1&&(u.add(c),c.usedTimes++),this}remove(a){const i=this.materialCache.get(a);for(const s of i)s.usedTimes--,s.usedTimes===0&&this.shaderCache.delete(s.code);return this.materialCache.delete(a),this}getVertexShaderID(a){return this._getShaderStage(a.vertexShader).id}getFragmentShaderID(a){return this._getShaderStage(a.fragmentShader).id}dispose(){this.shaderCache.clear(),this.materialCache.clear()}_getShaderCacheForMaterial(a){const i=this.materialCache;let s=i.get(a);return s===void 0&&(s=new Set,i.set(a,s)),s}_getShaderStage(a){const i=this.shaderCache;let s=i.get(a);return s===void 0&&(s=new xR(a),i.set(a,s)),s}}class xR{constructor(a){this.id=ER++,this.code=a,this.usedTimes=0}}function TR(e,a,i,s,o,c,u){const d=new Kl,h=new SR,g=new Set,_=[],m=new Map,E=o.logarithmicDepthBuffer;let M=o.precision;const R={MeshDepthMaterial:"depth",MeshDistanceMaterial:"distance",MeshNormalMaterial:"normal",MeshBasicMaterial:"basic",MeshLambertMaterial:"lambert",MeshPhongMaterial:"phong",MeshToonMaterial:"toon",MeshStandardMaterial:"physical",MeshPhysicalMaterial:"physical",MeshMatcapMaterial:"matcap",LineBasicMaterial:"basic",LineDashedMaterial:"dashed",PointsMaterial:"points",ShadowMaterial:"shadow",SpriteMaterial:"sprite"};function C(x){return g.add(x),x===0?"uv":`uv${x}`}function S(x,y,B,Z,j){const W=Z.fog,k=j.geometry,G=x.isMeshStandardMaterial?Z.environment:null,q=(x.isMeshStandardMaterial?i:a).get(x.envMap||G),re=q&&q.mapping===Oo?q.image.height:null,fe=R[x.type];x.precision!==null&&(M=o.getMaxPrecision(x.precision),M!==x.precision&&dn("WebGLProgram.getParameters:",x.precision,"not supported, using",M,"instead."));const pe=k.morphAttributes.position||k.morphAttributes.normal||k.morphAttributes.color,_e=pe!==void 0?pe.length:0;let Me=0;k.morphAttributes.position!==void 0&&(Me=1),k.morphAttributes.normal!==void 0&&(Me=2),k.morphAttributes.color!==void 0&&(Me=3);let Ne,we,gt,ce;if(fe){const Vt=sa[fe];Ne=Vt.vertexShader,we=Vt.fragmentShader}else Ne=x.vertexShader,we=x.fragmentShader,h.update(x),gt=h.getVertexShaderID(x),ce=h.getFragmentShaderID(x);const xe=e.getRenderTarget(),Ge=e.state.buffers.depth.getReversed(),St=j.isInstancedMesh===!0,Ze=j.isBatchedMesh===!0,at=!!x.map,Wt=!!x.matcap,_t=!!q,Ct=!!x.aoMap,Nt=!!x.lightMap,Tt=!!x.bumpMap,Pt=!!x.normalMap,Q=!!x.displacementMap,$t=!!x.emissiveMap,bt=!!x.metalnessMap,Ft=!!x.roughnessMap,ot=x.anisotropy>0,H=x.clearcoat>0,A=x.dispersion>0,te=x.iridescence>0,ge=x.sheen>0,Ee=x.transmission>0,ve=ot&&!!x.anisotropyMap,rt=H&&!!x.clearcoatMap,je=H&&!!x.clearcoatNormalMap,st=H&&!!x.clearcoatRoughnessMap,mt=te&&!!x.iridescenceMap,ye=te&&!!x.iridescenceThicknessMap,Ce=ge&&!!x.sheenColorMap,tt=ge&&!!x.sheenRoughnessMap,nt=!!x.specularMap,Le=!!x.specularColorMap,ct=!!x.specularIntensityMap,ee=Ee&&!!x.transmissionMap,de=Ee&&!!x.thicknessMap,Oe=!!x.gradientMap,Qe=!!x.alphaMap,De=x.alphaTest>0,Te=!!x.alphaHash,ke=!!x.extensions;let Et=Li;x.toneMapped&&(xe===null||xe.isXRRenderTarget===!0)&&(Et=e.toneMapping);const kt={shaderID:fe,shaderType:x.type,shaderName:x.name,vertexShader:Ne,fragmentShader:we,defines:x.defines,customVertexShaderID:gt,customFragmentShaderID:ce,isRawShaderMaterial:x.isRawShaderMaterial===!0,glslVersion:x.glslVersion,precision:M,batching:Ze,batchingColor:Ze&&j._colorsTexture!==null,instancing:St,instancingColor:St&&j.instanceColor!==null,instancingMorph:St&&j.morphTexture!==null,outputColorSpace:xe===null?e.outputColorSpace:xe.isXRRenderTarget===!0?xe.texture.colorSpace:oa,alphaToCoverage:!!x.alphaToCoverage,map:at,matcap:Wt,envMap:_t,envMapMode:_t&&q.mapping,envMapCubeUVHeight:re,aoMap:Ct,lightMap:Nt,bumpMap:Tt,normalMap:Pt,displacementMap:Q,emissiveMap:$t,normalMapObjectSpace:Pt&&x.normalMapType===Rg,normalMapTangentSpace:Pt&&x.normalMapType===Ag,metalnessMap:bt,roughnessMap:Ft,anisotropy:ot,anisotropyMap:ve,clearcoat:H,clearcoatMap:rt,clearcoatNormalMap:je,clearcoatRoughnessMap:st,dispersion:A,iridescence:te,iridescenceMap:mt,iridescenceThicknessMap:ye,sheen:ge,sheenColorMap:Ce,sheenRoughnessMap:tt,specularMap:nt,specularColorMap:Le,specularIntensityMap:ct,transmission:Ee,transmissionMap:ee,thicknessMap:de,gradientMap:Oe,opaque:x.transparent===!1&&x.blending===go&&x.alphaToCoverage===!1,alphaMap:Qe,alphaTest:De,alphaHash:Te,combine:x.combine,mapUv:at&&C(x.map.channel),aoMapUv:Ct&&C(x.aoMap.channel),lightMapUv:Nt&&C(x.lightMap.channel),bumpMapUv:Tt&&C(x.bumpMap.channel),normalMapUv:Pt&&C(x.normalMap.channel),displacementMapUv:Q&&C(x.displacementMap.channel),emissiveMapUv:$t&&C(x.emissiveMap.channel),metalnessMapUv:bt&&C(x.metalnessMap.channel),roughnessMapUv:Ft&&C(x.roughnessMap.channel),anisotropyMapUv:ve&&C(x.anisotropyMap.channel),clearcoatMapUv:rt&&C(x.clearcoatMap.channel),clearcoatNormalMapUv:je&&C(x.clearcoatNormalMap.channel),clearcoatRoughnessMapUv:st&&C(x.clearcoatRoughnessMap.channel),iridescenceMapUv:mt&&C(x.iridescenceMap.channel),iridescenceThicknessMapUv:ye&&C(x.iridescenceThicknessMap.channel),sheenColorMapUv:Ce&&C(x.sheenColorMap.channel),sheenRoughnessMapUv:tt&&C(x.sheenRoughnessMap.channel),specularMapUv:nt&&C(x.specularMap.channel),specularColorMapUv:Le&&C(x.specularColorMap.channel),specularIntensityMapUv:ct&&C(x.specularIntensityMap.channel),transmissionMapUv:ee&&C(x.transmissionMap.channel),thicknessMapUv:de&&C(x.thicknessMap.channel),alphaMapUv:Qe&&C(x.alphaMap.channel),vertexTangents:!!k.attributes.tangent&&(Pt||ot),vertexColors:x.vertexColors,vertexAlphas:x.vertexColors===!0&&!!k.attributes.color&&k.attributes.color.itemSize===4,pointsUvs:j.isPoints===!0&&!!k.attributes.uv&&(at||Qe),fog:!!W,useFog:x.fog===!0,fogExp2:!!W&&W.isFogExp2,flatShading:x.flatShading===!0&&x.wireframe===!1,sizeAttenuation:x.sizeAttenuation===!0,logarithmicDepthBuffer:E,reversedDepthBuffer:Ge,skinning:j.isSkinnedMesh===!0,morphTargets:k.morphAttributes.position!==void 0,morphNormals:k.morphAttributes.normal!==void 0,morphColors:k.morphAttributes.color!==void 0,morphTargetsCount:_e,morphTextureStride:Me,numDirLights:y.directional.length,numPointLights:y.point.length,numSpotLights:y.spot.length,numSpotLightMaps:y.spotLightMap.length,numRectAreaLights:y.rectArea.length,numHemiLights:y.hemi.length,numDirLightShadows:y.directionalShadowMap.length,numPointLightShadows:y.pointShadowMap.length,numSpotLightShadows:y.spotShadowMap.length,numSpotLightShadowsWithMaps:y.numSpotLightShadowsWithMaps,numLightProbes:y.numLightProbes,numClippingPlanes:u.numPlanes,numClipIntersection:u.numIntersection,dithering:x.dithering,shadowMapEnabled:e.shadowMap.enabled&&B.length>0,shadowMapType:e.shadowMap.type,toneMapping:Et,decodeVideoTexture:at&&x.map.isVideoTexture===!0&&Rn.getTransfer(x.map.colorSpace)===hn,decodeVideoTextureEmissive:$t&&x.emissiveMap.isVideoTexture===!0&&Rn.getTransfer(x.emissiveMap.colorSpace)===hn,premultipliedAlpha:x.premultipliedAlpha,doubleSided:x.side===ei,flipSided:x.side===ti,useDepthPacking:x.depthPacking>=0,depthPacking:x.depthPacking||0,index0AttributeName:x.index0AttributeName,extensionClipCullDistance:ke&&x.extensions.clipCullDistance===!0&&s.has("WEBGL_clip_cull_distance"),extensionMultiDraw:(ke&&x.extensions.multiDraw===!0||Ze)&&s.has("WEBGL_multi_draw"),rendererExtensionParallelShaderCompile:s.has("KHR_parallel_shader_compile"),customProgramCacheKey:x.customProgramCacheKey()};return kt.vertexUv1s=g.has(1),kt.vertexUv2s=g.has(2),kt.vertexUv3s=g.has(3),g.clear(),kt}function v(x){const y=[];if(x.shaderID?y.push(x.shaderID):(y.push(x.customVertexShaderID),y.push(x.customFragmentShaderID)),x.defines!==void 0)for(const B in x.defines)y.push(B),y.push(x.defines[B]);return x.isRawShaderMaterial===!1&&(T(y,x),D(y,x),y.push(e.outputColorSpace)),y.push(x.customProgramCacheKey),y.join()}function T(x,y){x.push(y.precision),x.push(y.outputColorSpace),x.push(y.envMapMode),x.push(y.envMapCubeUVHeight),x.push(y.mapUv),x.push(y.alphaMapUv),x.push(y.lightMapUv),x.push(y.aoMapUv),x.push(y.bumpMapUv),x.push(y.normalMapUv),x.push(y.displacementMapUv),x.push(y.emissiveMapUv),x.push(y.metalnessMapUv),x.push(y.roughnessMapUv),x.push(y.anisotropyMapUv),x.push(y.clearcoatMapUv),x.push(y.clearcoatNormalMapUv),x.push(y.clearcoatRoughnessMapUv),x.push(y.iridescenceMapUv),x.push(y.iridescenceThicknessMapUv),x.push(y.sheenColorMapUv),x.push(y.sheenRoughnessMapUv),x.push(y.specularMapUv),x.push(y.specularColorMapUv),x.push(y.specularIntensityMapUv),x.push(y.transmissionMapUv),x.push(y.thicknessMapUv),x.push(y.combine),x.push(y.fogExp2),x.push(y.sizeAttenuation),x.push(y.morphTargetsCount),x.push(y.morphAttributeCount),x.push(y.numDirLights),x.push(y.numPointLights),x.push(y.numSpotLights),x.push(y.numSpotLightMaps),x.push(y.numHemiLights),x.push(y.numRectAreaLights),x.push(y.numDirLightShadows),x.push(y.numPointLightShadows),x.push(y.numSpotLightShadows),x.push(y.numSpotLightShadowsWithMaps),x.push(y.numLightProbes),x.push(y.shadowMapType),x.push(y.toneMapping),x.push(y.numClippingPlanes),x.push(y.numClipIntersection),x.push(y.depthPacking)}function D(x,y){d.disableAll(),y.instancing&&d.enable(0),y.instancingColor&&d.enable(1),y.instancingMorph&&d.enable(2),y.matcap&&d.enable(3),y.envMap&&d.enable(4),y.normalMapObjectSpace&&d.enable(5),y.normalMapTangentSpace&&d.enable(6),y.clearcoat&&d.enable(7),y.iridescence&&d.enable(8),y.alphaTest&&d.enable(9),y.vertexColors&&d.enable(10),y.vertexAlphas&&d.enable(11),y.vertexUv1s&&d.enable(12),y.vertexUv2s&&d.enable(13),y.vertexUv3s&&d.enable(14),y.vertexTangents&&d.enable(15),y.anisotropy&&d.enable(16),y.alphaHash&&d.enable(17),y.batching&&d.enable(18),y.dispersion&&d.enable(19),y.batchingColor&&d.enable(20),y.gradientMap&&d.enable(21),x.push(d.mask),d.disableAll(),y.fog&&d.enable(0),y.useFog&&d.enable(1),y.flatShading&&d.enable(2),y.logarithmicDepthBuffer&&d.enable(3),y.reversedDepthBuffer&&d.enable(4),y.skinning&&d.enable(5),y.morphTargets&&d.enable(6),y.morphNormals&&d.enable(7),y.morphColors&&d.enable(8),y.premultipliedAlpha&&d.enable(9),y.shadowMapEnabled&&d.enable(10),y.doubleSided&&d.enable(11),y.flipSided&&d.enable(12),y.useDepthPacking&&d.enable(13),y.dithering&&d.enable(14),y.transmission&&d.enable(15),y.sheen&&d.enable(16),y.opaque&&d.enable(17),y.pointsUvs&&d.enable(18),y.decodeVideoTexture&&d.enable(19),y.decodeVideoTextureEmissive&&d.enable(20),y.alphaToCoverage&&d.enable(21),x.push(d.mask)}function U(x){const y=R[x.type];let B;if(y){const Z=sa[y];B=Nd.clone(Z.uniforms)}else B=x.uniforms;return B}function L(x,y){let B=m.get(y);return B!==void 0?++B.usedTimes:(B=new _R(e,y,x,c),_.push(B),m.set(y,B)),B}function N(x){if(--x.usedTimes===0){const y=_.indexOf(x);_[y]=_[_.length-1],_.pop(),m.delete(x.cacheKey),x.destroy()}}function z(x){h.remove(x)}function P(){h.dispose()}return{getParameters:S,getProgramCacheKey:v,getUniforms:U,acquireProgram:L,releaseProgram:N,releaseShaderCache:z,programs:_,dispose:P}}function MR(){let e=new WeakMap;function a(u){return e.has(u)}function i(u){let d=e.get(u);return d===void 0&&(d={},e.set(u,d)),d}function s(u){e.delete(u)}function o(u,d,h){e.get(u)[d]=h}function c(){e=new WeakMap}return{has:a,get:i,remove:s,update:o,dispose:c}}function yR(e,a){return e.groupOrder!==a.groupOrder?e.groupOrder-a.groupOrder:e.renderOrder!==a.renderOrder?e.renderOrder-a.renderOrder:e.material.id!==a.material.id?e.material.id-a.material.id:e.z!==a.z?e.z-a.z:e.id-a.id}function Fm(e,a){return e.groupOrder!==a.groupOrder?e.groupOrder-a.groupOrder:e.renderOrder!==a.renderOrder?e.renderOrder-a.renderOrder:e.z!==a.z?a.z-e.z:e.id-a.id}function Hm(){const e=[];let a=0;const i=[],s=[],o=[];function c(){a=0,i.length=0,s.length=0,o.length=0}function u(m,E,M,R,C,S){let v=e[a];return v===void 0?(v={id:m.id,object:m,geometry:E,material:M,groupOrder:R,renderOrder:m.renderOrder,z:C,group:S},e[a]=v):(v.id=m.id,v.object=m,v.geometry=E,v.material=M,v.groupOrder=R,v.renderOrder=m.renderOrder,v.z=C,v.group=S),a++,v}function d(m,E,M,R,C,S){const v=u(m,E,M,R,C,S);M.transmission>0?s.push(v):M.transparent===!0?o.push(v):i.push(v)}function h(m,E,M,R,C,S){const v=u(m,E,M,R,C,S);M.transmission>0?s.unshift(v):M.transparent===!0?o.unshift(v):i.unshift(v)}function g(m,E){i.length>1&&i.sort(m||yR),s.length>1&&s.sort(E||Fm),o.length>1&&o.sort(E||Fm)}function _(){for(let m=a,E=e.length;m<E;m++){const M=e[m];if(M.id===null)break;M.id=null,M.object=null,M.geometry=null,M.material=null,M.group=null}}return{opaque:i,transmissive:s,transparent:o,init:c,push:d,unshift:h,finish:_,sort:g}}function bR(){let e=new WeakMap;function a(s,o){const c=e.get(s);let u;return c===void 0?(u=new Hm,e.set(s,[u])):o>=c.length?(u=new Hm,c.push(u)):u=c[o],u}function i(){e=new WeakMap}return{get:a,dispose:i}}function AR(){const e={};return{get:function(a){if(e[a.id]!==void 0)return e[a.id];let i;switch(a.type){case"DirectionalLight":i={direction:new et,color:new xt};break;case"SpotLight":i={position:new et,direction:new et,color:new xt,distance:0,coneCos:0,penumbraCos:0,decay:0};break;case"PointLight":i={position:new et,color:new xt,distance:0,decay:0};break;case"HemisphereLight":i={direction:new et,skyColor:new xt,groundColor:new xt};break;case"RectAreaLight":i={color:new xt,position:new et,halfWidth:new et,halfHeight:new et};break}return e[a.id]=i,i}}}function RR(){const e={};return{get:function(a){if(e[a.id]!==void 0)return e[a.id];let i;switch(a.type){case"DirectionalLight":i={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Xt};break;case"SpotLight":i={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Xt};break;case"PointLight":i={shadowIntensity:1,shadowBias:0,shadowNormalBias:0,shadowRadius:1,shadowMapSize:new Xt,shadowCameraNear:1,shadowCameraFar:1e3};break}return e[a.id]=i,i}}}let CR=0;function UR(e,a){return(a.castShadow?2:0)-(e.castShadow?2:0)+(a.map?1:0)-(e.map?1:0)}function DR(e){const a=new AR,i=RR(),s={version:0,hash:{directionalLength:-1,pointLength:-1,spotLength:-1,rectAreaLength:-1,hemiLength:-1,numDirectionalShadows:-1,numPointShadows:-1,numSpotShadows:-1,numSpotMaps:-1,numLightProbes:-1},ambient:[0,0,0],probe:[],directional:[],directionalShadow:[],directionalShadowMap:[],directionalShadowMatrix:[],spot:[],spotLightMap:[],spotShadow:[],spotShadowMap:[],spotLightMatrix:[],rectArea:[],rectAreaLTC1:null,rectAreaLTC2:null,point:[],pointShadow:[],pointShadowMap:[],pointShadowMatrix:[],hemi:[],numSpotLightShadowsWithMaps:0,numLightProbes:0};for(let g=0;g<9;g++)s.probe.push(new et);const o=new et,c=new ir,u=new ir;function d(g){let _=0,m=0,E=0;for(let x=0;x<9;x++)s.probe[x].set(0,0,0);let M=0,R=0,C=0,S=0,v=0,T=0,D=0,U=0,L=0,N=0,z=0;g.sort(UR);for(let x=0,y=g.length;x<y;x++){const B=g[x],Z=B.color,j=B.intensity,W=B.distance;let k=null;if(B.shadow&&B.shadow.map&&(B.shadow.map.texture.format===bs?k=B.shadow.map.texture:k=B.shadow.map.depthTexture||B.shadow.map.texture),B.isAmbientLight)_+=Z.r*j,m+=Z.g*j,E+=Z.b*j;else if(B.isLightProbe){for(let G=0;G<9;G++)s.probe[G].addScaledVector(B.sh.coefficients[G],j);z++}else if(B.isDirectionalLight){const G=a.get(B);if(G.color.copy(B.color).multiplyScalar(B.intensity),B.castShadow){const q=B.shadow,re=i.get(B);re.shadowIntensity=q.intensity,re.shadowBias=q.bias,re.shadowNormalBias=q.normalBias,re.shadowRadius=q.radius,re.shadowMapSize=q.mapSize,s.directionalShadow[M]=re,s.directionalShadowMap[M]=k,s.directionalShadowMatrix[M]=B.shadow.matrix,T++}s.directional[M]=G,M++}else if(B.isSpotLight){const G=a.get(B);G.position.setFromMatrixPosition(B.matrixWorld),G.color.copy(Z).multiplyScalar(j),G.distance=W,G.coneCos=Math.cos(B.angle),G.penumbraCos=Math.cos(B.angle*(1-B.penumbra)),G.decay=B.decay,s.spot[C]=G;const q=B.shadow;if(B.map&&(s.spotLightMap[L]=B.map,L++,q.updateMatrices(B),B.castShadow&&N++),s.spotLightMatrix[C]=q.matrix,B.castShadow){const re=i.get(B);re.shadowIntensity=q.intensity,re.shadowBias=q.bias,re.shadowNormalBias=q.normalBias,re.shadowRadius=q.radius,re.shadowMapSize=q.mapSize,s.spotShadow[C]=re,s.spotShadowMap[C]=k,U++}C++}else if(B.isRectAreaLight){const G=a.get(B);G.color.copy(Z).multiplyScalar(j),G.halfWidth.set(B.width*.5,0,0),G.halfHeight.set(0,B.height*.5,0),s.rectArea[S]=G,S++}else if(B.isPointLight){const G=a.get(B);if(G.color.copy(B.color).multiplyScalar(B.intensity),G.distance=B.distance,G.decay=B.decay,B.castShadow){const q=B.shadow,re=i.get(B);re.shadowIntensity=q.intensity,re.shadowBias=q.bias,re.shadowNormalBias=q.normalBias,re.shadowRadius=q.radius,re.shadowMapSize=q.mapSize,re.shadowCameraNear=q.camera.near,re.shadowCameraFar=q.camera.far,s.pointShadow[R]=re,s.pointShadowMap[R]=k,s.pointShadowMatrix[R]=B.shadow.matrix,D++}s.point[R]=G,R++}else if(B.isHemisphereLight){const G=a.get(B);G.skyColor.copy(B.color).multiplyScalar(j),G.groundColor.copy(B.groundColor).multiplyScalar(j),s.hemi[v]=G,v++}}S>0&&(e.has("OES_texture_float_linear")===!0?(s.rectAreaLTC1=Ke.LTC_FLOAT_1,s.rectAreaLTC2=Ke.LTC_FLOAT_2):(s.rectAreaLTC1=Ke.LTC_HALF_1,s.rectAreaLTC2=Ke.LTC_HALF_2)),s.ambient[0]=_,s.ambient[1]=m,s.ambient[2]=E;const P=s.hash;(P.directionalLength!==M||P.pointLength!==R||P.spotLength!==C||P.rectAreaLength!==S||P.hemiLength!==v||P.numDirectionalShadows!==T||P.numPointShadows!==D||P.numSpotShadows!==U||P.numSpotMaps!==L||P.numLightProbes!==z)&&(s.directional.length=M,s.spot.length=C,s.rectArea.length=S,s.point.length=R,s.hemi.length=v,s.directionalShadow.length=T,s.directionalShadowMap.length=T,s.pointShadow.length=D,s.pointShadowMap.length=D,s.spotShadow.length=U,s.spotShadowMap.length=U,s.directionalShadowMatrix.length=T,s.pointShadowMatrix.length=D,s.spotLightMatrix.length=U+L-N,s.spotLightMap.length=L,s.numSpotLightShadowsWithMaps=N,s.numLightProbes=z,P.directionalLength=M,P.pointLength=R,P.spotLength=C,P.rectAreaLength=S,P.hemiLength=v,P.numDirectionalShadows=T,P.numPointShadows=D,P.numSpotShadows=U,P.numSpotMaps=L,P.numLightProbes=z,s.version=CR++)}function h(g,_){let m=0,E=0,M=0,R=0,C=0;const S=_.matrixWorldInverse;for(let v=0,T=g.length;v<T;v++){const D=g[v];if(D.isDirectionalLight){const U=s.directional[m];U.direction.setFromMatrixPosition(D.matrixWorld),o.setFromMatrixPosition(D.target.matrixWorld),U.direction.sub(o),U.direction.transformDirection(S),m++}else if(D.isSpotLight){const U=s.spot[M];U.position.setFromMatrixPosition(D.matrixWorld),U.position.applyMatrix4(S),U.direction.setFromMatrixPosition(D.matrixWorld),o.setFromMatrixPosition(D.target.matrixWorld),U.direction.sub(o),U.direction.transformDirection(S),M++}else if(D.isRectAreaLight){const U=s.rectArea[R];U.position.setFromMatrixPosition(D.matrixWorld),U.position.applyMatrix4(S),u.identity(),c.copy(D.matrixWorld),c.premultiply(S),u.extractRotation(c),U.halfWidth.set(D.width*.5,0,0),U.halfHeight.set(0,D.height*.5,0),U.halfWidth.applyMatrix4(u),U.halfHeight.applyMatrix4(u),R++}else if(D.isPointLight){const U=s.point[E];U.position.setFromMatrixPosition(D.matrixWorld),U.position.applyMatrix4(S),E++}else if(D.isHemisphereLight){const U=s.hemi[C];U.direction.setFromMatrixPosition(D.matrixWorld),U.direction.transformDirection(S),C++}}}return{setup:d,setupView:h,state:s}}function zm(e){const a=new DR(e),i=[],s=[];function o(_){g.camera=_,i.length=0,s.length=0}function c(_){i.push(_)}function u(_){s.push(_)}function d(){a.setup(i)}function h(_){a.setupView(i,_)}const g={lightsArray:i,shadowsArray:s,camera:null,lights:a,transmissionRenderTarget:{}};return{init:o,state:g,setupLights:d,setupLightsView:h,pushLight:c,pushShadow:u}}function wR(e){let a=new WeakMap;function i(o,c=0){const u=a.get(o);let d;return u===void 0?(d=new zm(e),a.set(o,[d])):c>=u.length?(d=new zm(e),u.push(d)):d=u[c],d}function s(){a=new WeakMap}return{get:i,dispose:s}}const NR=`void main() {
	gl_Position = vec4( position, 1.0 );
}`,LR=`uniform sampler2D shadow_pass;
uniform vec2 resolution;
uniform float radius;
void main() {
	const float samples = float( VSM_SAMPLES );
	float mean = 0.0;
	float squared_mean = 0.0;
	float uvStride = samples <= 1.0 ? 0.0 : 2.0 / ( samples - 1.0 );
	float uvStart = samples <= 1.0 ? 0.0 : - 1.0;
	for ( float i = 0.0; i < samples; i ++ ) {
		float uvOffset = uvStart + i * uvStride;
		#ifdef HORIZONTAL_PASS
			vec2 distribution = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( uvOffset, 0.0 ) * radius ) / resolution ).rg;
			mean += distribution.x;
			squared_mean += distribution.y * distribution.y + distribution.x * distribution.x;
		#else
			float depth = texture2D( shadow_pass, ( gl_FragCoord.xy + vec2( 0.0, uvOffset ) * radius ) / resolution ).r;
			mean += depth;
			squared_mean += depth * depth;
		#endif
	}
	mean = mean / samples;
	squared_mean = squared_mean / samples;
	float std_dev = sqrt( max( 0.0, squared_mean - mean * mean ) );
	gl_FragColor = vec4( mean, std_dev, 0.0, 1.0 );
}`,OR=[new et(1,0,0),new et(-1,0,0),new et(0,1,0),new et(0,-1,0),new et(0,0,1),new et(0,0,-1)],PR=[new et(0,-1,0),new et(0,-1,0),new et(0,0,1),new et(0,0,-1),new et(0,-1,0),new et(0,-1,0)],Gm=new ir,io=new et,Vu=new et;function IR(e,a,i){let s=new Sd;const o=new Xt,c=new Xt,u=new qn,d=new vg,h=new gg,g={},_=i.maxTextureSize,m={[Lr]:ti,[ti]:Lr,[ei]:ei},E=new On({defines:{VSM_SAMPLES:8},uniforms:{shadow_pass:{value:null},resolution:{value:new Xt},radius:{value:4}},vertexShader:NR,fragmentShader:LR}),M=E.clone();M.defines.HORIZONTAL_PASS=1;const R=new zr;R.setAttribute("position",new wa(new Float32Array([-1,-1,.5,3,-1,.5,-1,3,.5]),3));const C=new Oi(R,E),S=this;this.enabled=!1,this.autoUpdate=!0,this.needsUpdate=!1,this.type=Ms;let v=this.type;this.render=function(N,z,P){if(S.enabled===!1||S.autoUpdate===!1&&S.needsUpdate===!1||N.length===0)return;N.type===vo&&(dn("WebGLShadowMap: PCFSoftShadowMap has been deprecated. Using PCFShadowMap instead."),N.type=Ms);const x=e.getRenderTarget(),y=e.getActiveCubeFace(),B=e.getActiveMipmapLevel(),Z=e.state;Z.setBlending(Zn),Z.buffers.depth.getReversed()===!0?Z.buffers.color.setClear(0,0,0,0):Z.buffers.color.setClear(1,1,1,1),Z.buffers.depth.setTest(!0),Z.setScissorTest(!1);const j=v!==this.type;j&&z.traverse(function(W){W.material&&(Array.isArray(W.material)?W.material.forEach(k=>k.needsUpdate=!0):W.material.needsUpdate=!0)});for(let W=0,k=N.length;W<k;W++){const G=N[W],q=G.shadow;if(q===void 0){dn("WebGLShadowMap:",G,"has no shadow.");continue}if(q.autoUpdate===!1&&q.needsUpdate===!1)continue;o.copy(q.mapSize);const re=q.getFrameExtents();if(o.multiply(re),c.copy(q.mapSize),(o.x>_||o.y>_)&&(o.x>_&&(c.x=Math.floor(_/re.x),o.x=c.x*re.x,q.mapSize.x=c.x),o.y>_&&(c.y=Math.floor(_/re.y),o.y=c.y*re.y,q.mapSize.y=c.y)),q.map===null||j===!0){if(q.map!==null&&(q.map.depthTexture!==null&&(q.map.depthTexture.dispose(),q.map.depthTexture=null),q.map.dispose()),this.type===Ur){if(G.isPointLight){dn("WebGLShadowMap: VSM shadow maps are not supported for PointLights. Use PCF or BasicShadowMap instead.");continue}q.map=new xn(o.x,o.y,{format:bs,type:Un,minFilter:cn,magFilter:cn,generateMipmaps:!1}),q.map.texture.name=G.name+".shadowMap",q.map.depthTexture=new Ir(o.x,o.y,zn),q.map.depthTexture.name=G.name+".shadowMapDepth",q.map.depthTexture.format=Or,q.map.depthTexture.compareFunction=null,q.map.depthTexture.minFilter=xi,q.map.depthTexture.magFilter=xi}else{G.isPointLight?(q.map=new rc(o.x),q.map.depthTexture=new _g(o.x,ga)):(q.map=new xn(o.x,o.y),q.map.depthTexture=new Ir(o.x,o.y,ga)),q.map.depthTexture.name=G.name+".shadowMap",q.map.depthTexture.format=Or;const pe=e.state.buffers.depth.getReversed();this.type===Ms?(q.map.depthTexture.compareFunction=pe?ic:ac,q.map.depthTexture.minFilter=cn,q.map.depthTexture.magFilter=cn):(q.map.depthTexture.compareFunction=null,q.map.depthTexture.minFilter=xi,q.map.depthTexture.magFilter=xi)}q.camera.updateProjectionMatrix()}const fe=q.map.isWebGLCubeRenderTarget?6:1;for(let pe=0;pe<fe;pe++){if(q.map.isWebGLCubeRenderTarget)e.setRenderTarget(q.map,pe),e.clear();else{pe===0&&(e.setRenderTarget(q.map),e.clear());const _e=q.getViewport(pe);u.set(c.x*_e.x,c.y*_e.y,c.x*_e.z,c.y*_e.w),Z.viewport(u)}if(G.isPointLight){const _e=q.camera,Me=q.matrix,Ne=G.distance||_e.far;Ne!==_e.far&&(_e.far=Ne,_e.updateProjectionMatrix()),io.setFromMatrixPosition(G.matrixWorld),_e.position.copy(io),Vu.copy(_e.position),Vu.add(OR[pe]),_e.up.copy(PR[pe]),_e.lookAt(Vu),_e.updateMatrixWorld(),Me.makeTranslation(-io.x,-io.y,-io.z),Gm.multiplyMatrices(_e.projectionMatrix,_e.matrixWorldInverse),q._frustum.setFromProjectionMatrix(Gm,_e.coordinateSystem,_e.reversedDepth)}else q.updateMatrices(G);s=q.getFrustum(),U(z,P,q.camera,G,this.type)}q.isPointLightShadow!==!0&&this.type===Ur&&T(q,P),q.needsUpdate=!1}v=this.type,S.needsUpdate=!1,e.setRenderTarget(x,y,B)};function T(N,z){const P=a.update(C);E.defines.VSM_SAMPLES!==N.blurSamples&&(E.defines.VSM_SAMPLES=N.blurSamples,M.defines.VSM_SAMPLES=N.blurSamples,E.needsUpdate=!0,M.needsUpdate=!0),N.mapPass===null&&(N.mapPass=new xn(o.x,o.y,{format:bs,type:Un})),E.uniforms.shadow_pass.value=N.map.depthTexture,E.uniforms.resolution.value=N.mapSize,E.uniforms.radius.value=N.radius,e.setRenderTarget(N.mapPass),e.clear(),e.renderBufferDirect(z,null,P,E,C,null),M.uniforms.shadow_pass.value=N.mapPass.texture,M.uniforms.resolution.value=N.mapSize,M.uniforms.radius.value=N.radius,e.setRenderTarget(N.map),e.clear(),e.renderBufferDirect(z,null,P,M,C,null)}function D(N,z,P,x){let y=null;const B=P.isPointLight===!0?N.customDistanceMaterial:N.customDepthMaterial;if(B!==void 0)y=B;else if(y=P.isPointLight===!0?h:d,e.localClippingEnabled&&z.clipShadows===!0&&Array.isArray(z.clippingPlanes)&&z.clippingPlanes.length!==0||z.displacementMap&&z.displacementScale!==0||z.alphaMap&&z.alphaTest>0||z.map&&z.alphaTest>0||z.alphaToCoverage===!0){const Z=y.uuid,j=z.uuid;let W=g[Z];W===void 0&&(W={},g[Z]=W);let k=W[j];k===void 0&&(k=y.clone(),W[j]=k,z.addEventListener("dispose",L)),y=k}if(y.visible=z.visible,y.wireframe=z.wireframe,x===Ur?y.side=z.shadowSide!==null?z.shadowSide:z.side:y.side=z.shadowSide!==null?z.shadowSide:m[z.side],y.alphaMap=z.alphaMap,y.alphaTest=z.alphaToCoverage===!0?.5:z.alphaTest,y.map=z.map,y.clipShadows=z.clipShadows,y.clippingPlanes=z.clippingPlanes,y.clipIntersection=z.clipIntersection,y.displacementMap=z.displacementMap,y.displacementScale=z.displacementScale,y.displacementBias=z.displacementBias,y.wireframeLinewidth=z.wireframeLinewidth,y.linewidth=z.linewidth,P.isPointLight===!0&&y.isMeshDistanceMaterial===!0){const Z=e.properties.get(y);Z.light=P}return y}function U(N,z,P,x,y){if(N.visible===!1)return;if(N.layers.test(z.layers)&&(N.isMesh||N.isLine||N.isPoints)&&(N.castShadow||N.receiveShadow&&y===Ur)&&(!N.frustumCulled||s.intersectsObject(N))){N.modelViewMatrix.multiplyMatrices(P.matrixWorldInverse,N.matrixWorld);const j=a.update(N),W=N.material;if(Array.isArray(W)){const k=j.groups;for(let G=0,q=k.length;G<q;G++){const re=k[G],fe=W[re.materialIndex];if(fe&&fe.visible){const pe=D(N,fe,x,y);N.onBeforeShadow(e,N,z,P,j,pe,re),e.renderBufferDirect(P,null,j,pe,N,re),N.onAfterShadow(e,N,z,P,j,pe,re)}}}else if(W.visible){const k=D(N,W,x,y);N.onBeforeShadow(e,N,z,P,j,k,null),e.renderBufferDirect(P,null,j,k,N,null),N.onAfterShadow(e,N,z,P,j,k,null)}}const Z=N.children;for(let j=0,W=Z.length;j<W;j++)U(Z[j],z,P,x,y)}function L(N){N.target.removeEventListener("dispose",L);for(const P in g){const x=g[P],y=N.target.uuid;y in x&&(x[y].dispose(),delete x[y])}}}const BR={[ql]:yo,[Yl]:Wl,[jl]:Xl,[To]:kl,[yo]:ql,[Wl]:Yl,[Xl]:jl,[kl]:To};function FR(e,a){function i(){let ee=!1;const de=new qn;let Oe=null;const Qe=new qn(0,0,0,0);return{setMask:function(De){Oe!==De&&!ee&&(e.colorMask(De,De,De,De),Oe=De)},setLocked:function(De){ee=De},setClear:function(De,Te,ke,Et,kt){kt===!0&&(De*=Et,Te*=Et,ke*=Et),de.set(De,Te,ke,Et),Qe.equals(de)===!1&&(e.clearColor(De,Te,ke,Et),Qe.copy(de))},reset:function(){ee=!1,Oe=null,Qe.set(-1,0,0,0)}}}function s(){let ee=!1,de=!1,Oe=null,Qe=null,De=null;return{setReversed:function(Te){if(de!==Te){const ke=a.get("EXT_clip_control");Te?ke.clipControlEXT(ke.LOWER_LEFT_EXT,ke.ZERO_TO_ONE_EXT):ke.clipControlEXT(ke.LOWER_LEFT_EXT,ke.NEGATIVE_ONE_TO_ONE_EXT),de=Te;const Et=De;De=null,this.setClear(Et)}},getReversed:function(){return de},setTest:function(Te){Te?xe(e.DEPTH_TEST):Ge(e.DEPTH_TEST)},setMask:function(Te){Oe!==Te&&!ee&&(e.depthMask(Te),Oe=Te)},setFunc:function(Te){if(de&&(Te=BR[Te]),Qe!==Te){switch(Te){case ql:e.depthFunc(e.NEVER);break;case yo:e.depthFunc(e.ALWAYS);break;case Yl:e.depthFunc(e.LESS);break;case To:e.depthFunc(e.LEQUAL);break;case jl:e.depthFunc(e.EQUAL);break;case kl:e.depthFunc(e.GEQUAL);break;case Wl:e.depthFunc(e.GREATER);break;case Xl:e.depthFunc(e.NOTEQUAL);break;default:e.depthFunc(e.LEQUAL)}Qe=Te}},setLocked:function(Te){ee=Te},setClear:function(Te){De!==Te&&(de&&(Te=1-Te),e.clearDepth(Te),De=Te)},reset:function(){ee=!1,Oe=null,Qe=null,De=null,de=!1}}}function o(){let ee=!1,de=null,Oe=null,Qe=null,De=null,Te=null,ke=null,Et=null,kt=null;return{setTest:function(Vt){ee||(Vt?xe(e.STENCIL_TEST):Ge(e.STENCIL_TEST))},setMask:function(Vt){de!==Vt&&!ee&&(e.stencilMask(Vt),de=Vt)},setFunc:function(Vt,ci,mi){(Oe!==Vt||Qe!==ci||De!==mi)&&(e.stencilFunc(Vt,ci,mi),Oe=Vt,Qe=ci,De=mi)},setOp:function(Vt,ci,mi){(Te!==Vt||ke!==ci||Et!==mi)&&(e.stencilOp(Vt,ci,mi),Te=Vt,ke=ci,Et=mi)},setLocked:function(Vt){ee=Vt},setClear:function(Vt){kt!==Vt&&(e.clearStencil(Vt),kt=Vt)},reset:function(){ee=!1,de=null,Oe=null,Qe=null,De=null,Te=null,ke=null,Et=null,kt=null}}}const c=new i,u=new s,d=new o,h=new WeakMap,g=new WeakMap;let _={},m={},E=new WeakMap,M=[],R=null,C=!1,S=null,v=null,T=null,D=null,U=null,L=null,N=null,z=new xt(0,0,0),P=0,x=!1,y=null,B=null,Z=null,j=null,W=null;const k=e.getParameter(e.MAX_COMBINED_TEXTURE_IMAGE_UNITS);let G=!1,q=0;const re=e.getParameter(e.VERSION);re.indexOf("WebGL")!==-1?(q=parseFloat(/^WebGL (\d)/.exec(re)[1]),G=q>=1):re.indexOf("OpenGL ES")!==-1&&(q=parseFloat(/^OpenGL ES (\d)/.exec(re)[1]),G=q>=2);let fe=null,pe={};const _e=e.getParameter(e.SCISSOR_BOX),Me=e.getParameter(e.VIEWPORT),Ne=new qn().fromArray(_e),we=new qn().fromArray(Me);function gt(ee,de,Oe,Qe){const De=new Uint8Array(4),Te=e.createTexture();e.bindTexture(ee,Te),e.texParameteri(ee,e.TEXTURE_MIN_FILTER,e.NEAREST),e.texParameteri(ee,e.TEXTURE_MAG_FILTER,e.NEAREST);for(let ke=0;ke<Oe;ke++)ee===e.TEXTURE_3D||ee===e.TEXTURE_2D_ARRAY?e.texImage3D(de,0,e.RGBA,1,1,Qe,0,e.RGBA,e.UNSIGNED_BYTE,De):e.texImage2D(de+ke,0,e.RGBA,1,1,0,e.RGBA,e.UNSIGNED_BYTE,De);return Te}const ce={};ce[e.TEXTURE_2D]=gt(e.TEXTURE_2D,e.TEXTURE_2D,1),ce[e.TEXTURE_CUBE_MAP]=gt(e.TEXTURE_CUBE_MAP,e.TEXTURE_CUBE_MAP_POSITIVE_X,6),ce[e.TEXTURE_2D_ARRAY]=gt(e.TEXTURE_2D_ARRAY,e.TEXTURE_2D_ARRAY,1,1),ce[e.TEXTURE_3D]=gt(e.TEXTURE_3D,e.TEXTURE_3D,1,1),c.setClear(0,0,0,1),u.setClear(1),d.setClear(0),xe(e.DEPTH_TEST),u.setFunc(To),Tt(!1),Pt(ed),xe(e.CULL_FACE),Ct(Zn);function xe(ee){_[ee]!==!0&&(e.enable(ee),_[ee]=!0)}function Ge(ee){_[ee]!==!1&&(e.disable(ee),_[ee]=!1)}function St(ee,de){return m[ee]!==de?(e.bindFramebuffer(ee,de),m[ee]=de,ee===e.DRAW_FRAMEBUFFER&&(m[e.FRAMEBUFFER]=de),ee===e.FRAMEBUFFER&&(m[e.DRAW_FRAMEBUFFER]=de),!0):!1}function Ze(ee,de){let Oe=M,Qe=!1;if(ee){Oe=E.get(de),Oe===void 0&&(Oe=[],E.set(de,Oe));const De=ee.textures;if(Oe.length!==De.length||Oe[0]!==e.COLOR_ATTACHMENT0){for(let Te=0,ke=De.length;Te<ke;Te++)Oe[Te]=e.COLOR_ATTACHMENT0+Te;Oe.length=De.length,Qe=!0}}else Oe[0]!==e.BACK&&(Oe[0]=e.BACK,Qe=!0);Qe&&e.drawBuffers(Oe)}function at(ee){return R!==ee?(e.useProgram(ee),R=ee,!0):!1}const Wt={[Ts]:e.FUNC_ADD,[kv]:e.FUNC_SUBTRACT,[Wv]:e.FUNC_REVERSE_SUBTRACT};Wt[Ig]=e.MIN,Wt[Bg]=e.MAX;const _t={[sg]:e.ZERO,[rg]:e.ONE,[ag]:e.SRC_COLOR,[ig]:e.SRC_ALPHA,[ng]:e.SRC_ALPHA_SATURATE,[tg]:e.DST_COLOR,[eg]:e.DST_ALPHA,[$v]:e.ONE_MINUS_SRC_COLOR,[Jv]:e.ONE_MINUS_SRC_ALPHA,[Qv]:e.ONE_MINUS_DST_COLOR,[Kv]:e.ONE_MINUS_DST_ALPHA,[Zv]:e.CONSTANT_COLOR,[qv]:e.ONE_MINUS_CONSTANT_COLOR,[Yv]:e.CONSTANT_ALPHA,[jv]:e.ONE_MINUS_CONSTANT_ALPHA};function Ct(ee,de,Oe,Qe,De,Te,ke,Et,kt,Vt){if(ee===Zn){C===!0&&(Ge(e.BLEND),C=!1);return}if(C===!1&&(xe(e.BLEND),C=!0),ee!==bg){if(ee!==S||Vt!==x){if((v!==Ts||U!==Ts)&&(e.blendEquation(e.FUNC_ADD),v=Ts,U=Ts),Vt)switch(ee){case go:e.blendFuncSeparate(e.ONE,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case Zi:e.blendFunc(e.ONE,e.ONE);break;case nd:e.blendFuncSeparate(e.ZERO,e.ONE_MINUS_SRC_COLOR,e.ZERO,e.ONE);break;case td:e.blendFuncSeparate(e.DST_COLOR,e.ONE_MINUS_SRC_ALPHA,e.ZERO,e.ONE);break;default:_n("WebGLState: Invalid blending: ",ee);break}else switch(ee){case go:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE_MINUS_SRC_ALPHA,e.ONE,e.ONE_MINUS_SRC_ALPHA);break;case Zi:e.blendFuncSeparate(e.SRC_ALPHA,e.ONE,e.ONE,e.ONE);break;case nd:_n("WebGLState: SubtractiveBlending requires material.premultipliedAlpha = true");break;case td:_n("WebGLState: MultiplyBlending requires material.premultipliedAlpha = true");break;default:_n("WebGLState: Invalid blending: ",ee);break}T=null,D=null,L=null,N=null,z.set(0,0,0),P=0,S=ee,x=Vt}return}De=De||de,Te=Te||Oe,ke=ke||Qe,(de!==v||De!==U)&&(e.blendEquationSeparate(Wt[de],Wt[De]),v=de,U=De),(Oe!==T||Qe!==D||Te!==L||ke!==N)&&(e.blendFuncSeparate(_t[Oe],_t[Qe],_t[Te],_t[ke]),T=Oe,D=Qe,L=Te,N=ke),(Et.equals(z)===!1||kt!==P)&&(e.blendColor(Et.r,Et.g,Et.b,kt),z.copy(Et),P=kt),S=ee,x=!1}function Nt(ee,de){ee.side===ei?Ge(e.CULL_FACE):xe(e.CULL_FACE);let Oe=ee.side===ti;de&&(Oe=!Oe),Tt(Oe),ee.blending===go&&ee.transparent===!1?Ct(Zn):Ct(ee.blending,ee.blendEquation,ee.blendSrc,ee.blendDst,ee.blendEquationAlpha,ee.blendSrcAlpha,ee.blendDstAlpha,ee.blendColor,ee.blendAlpha,ee.premultipliedAlpha),u.setFunc(ee.depthFunc),u.setTest(ee.depthTest),u.setMask(ee.depthWrite),c.setMask(ee.colorWrite);const Qe=ee.stencilWrite;d.setTest(Qe),Qe&&(d.setMask(ee.stencilWriteMask),d.setFunc(ee.stencilFunc,ee.stencilRef,ee.stencilFuncMask),d.setOp(ee.stencilFail,ee.stencilZFail,ee.stencilZPass)),$t(ee.polygonOffset,ee.polygonOffsetFactor,ee.polygonOffsetUnits),ee.alphaToCoverage===!0?xe(e.SAMPLE_ALPHA_TO_COVERAGE):Ge(e.SAMPLE_ALPHA_TO_COVERAGE)}function Tt(ee){y!==ee&&(ee?e.frontFace(e.CW):e.frontFace(e.CCW),y=ee)}function Pt(ee){ee!==Mg?(xe(e.CULL_FACE),ee!==B&&(ee===ed?e.cullFace(e.BACK):ee===yg?e.cullFace(e.FRONT):e.cullFace(e.FRONT_AND_BACK))):Ge(e.CULL_FACE),B=ee}function Q(ee){ee!==Z&&(G&&e.lineWidth(ee),Z=ee)}function $t(ee,de,Oe){ee?(xe(e.POLYGON_OFFSET_FILL),(j!==de||W!==Oe)&&(e.polygonOffset(de,Oe),j=de,W=Oe)):Ge(e.POLYGON_OFFSET_FILL)}function bt(ee){ee?xe(e.SCISSOR_TEST):Ge(e.SCISSOR_TEST)}function Ft(ee){ee===void 0&&(ee=e.TEXTURE0+k-1),fe!==ee&&(e.activeTexture(ee),fe=ee)}function ot(ee,de,Oe){Oe===void 0&&(fe===null?Oe=e.TEXTURE0+k-1:Oe=fe);let Qe=pe[Oe];Qe===void 0&&(Qe={type:void 0,texture:void 0},pe[Oe]=Qe),(Qe.type!==ee||Qe.texture!==de)&&(fe!==Oe&&(e.activeTexture(Oe),fe=Oe),e.bindTexture(ee,de||ce[ee]),Qe.type=ee,Qe.texture=de)}function H(){const ee=pe[fe];ee!==void 0&&ee.type!==void 0&&(e.bindTexture(ee.type,null),ee.type=void 0,ee.texture=void 0)}function A(){try{e.compressedTexImage2D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function te(){try{e.compressedTexImage3D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function ge(){try{e.texSubImage2D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function Ee(){try{e.texSubImage3D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function ve(){try{e.compressedTexSubImage2D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function rt(){try{e.compressedTexSubImage3D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function je(){try{e.texStorage2D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function st(){try{e.texStorage3D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function mt(){try{e.texImage2D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function ye(){try{e.texImage3D(...arguments)}catch(ee){_n("WebGLState:",ee)}}function Ce(ee){Ne.equals(ee)===!1&&(e.scissor(ee.x,ee.y,ee.z,ee.w),Ne.copy(ee))}function tt(ee){we.equals(ee)===!1&&(e.viewport(ee.x,ee.y,ee.z,ee.w),we.copy(ee))}function nt(ee,de){let Oe=g.get(de);Oe===void 0&&(Oe=new WeakMap,g.set(de,Oe));let Qe=Oe.get(ee);Qe===void 0&&(Qe=e.getUniformBlockIndex(de,ee.name),Oe.set(ee,Qe))}function Le(ee,de){const Qe=g.get(de).get(ee);h.get(de)!==Qe&&(e.uniformBlockBinding(de,Qe,ee.__bindingPointIndex),h.set(de,Qe))}function ct(){e.disable(e.BLEND),e.disable(e.CULL_FACE),e.disable(e.DEPTH_TEST),e.disable(e.POLYGON_OFFSET_FILL),e.disable(e.SCISSOR_TEST),e.disable(e.STENCIL_TEST),e.disable(e.SAMPLE_ALPHA_TO_COVERAGE),e.blendEquation(e.FUNC_ADD),e.blendFunc(e.ONE,e.ZERO),e.blendFuncSeparate(e.ONE,e.ZERO,e.ONE,e.ZERO),e.blendColor(0,0,0,0),e.colorMask(!0,!0,!0,!0),e.clearColor(0,0,0,0),e.depthMask(!0),e.depthFunc(e.LESS),u.setReversed(!1),e.clearDepth(1),e.stencilMask(4294967295),e.stencilFunc(e.ALWAYS,0,4294967295),e.stencilOp(e.KEEP,e.KEEP,e.KEEP),e.clearStencil(0),e.cullFace(e.BACK),e.frontFace(e.CCW),e.polygonOffset(0,0),e.activeTexture(e.TEXTURE0),e.bindFramebuffer(e.FRAMEBUFFER,null),e.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),e.bindFramebuffer(e.READ_FRAMEBUFFER,null),e.useProgram(null),e.lineWidth(1),e.scissor(0,0,e.canvas.width,e.canvas.height),e.viewport(0,0,e.canvas.width,e.canvas.height),_={},fe=null,pe={},m={},E=new WeakMap,M=[],R=null,C=!1,S=null,v=null,T=null,D=null,U=null,L=null,N=null,z=new xt(0,0,0),P=0,x=!1,y=null,B=null,Z=null,j=null,W=null,Ne.set(0,0,e.canvas.width,e.canvas.height),we.set(0,0,e.canvas.width,e.canvas.height),c.reset(),u.reset(),d.reset()}return{buffers:{color:c,depth:u,stencil:d},enable:xe,disable:Ge,bindFramebuffer:St,drawBuffers:Ze,useProgram:at,setBlending:Ct,setMaterial:Nt,setFlipSided:Tt,setCullFace:Pt,setLineWidth:Q,setPolygonOffset:$t,setScissorTest:bt,activeTexture:Ft,bindTexture:ot,unbindTexture:H,compressedTexImage2D:A,compressedTexImage3D:te,texImage2D:mt,texImage3D:ye,updateUBOMapping:nt,uniformBlockBinding:Le,texStorage2D:je,texStorage3D:st,texSubImage2D:ge,texSubImage3D:Ee,compressedTexSubImage2D:ve,compressedTexSubImage3D:rt,scissor:Ce,viewport:tt,reset:ct}}function HR(e,a,i,s,o,c,u){const d=a.has("WEBGL_multisampled_render_to_texture")?a.get("WEBGL_multisampled_render_to_texture"):null,h=typeof navigator>"u"?!1:/OculusBrowser/g.test(navigator.userAgent),g=new Xt,_=new WeakMap;let m;const E=new WeakMap;let M=!1;try{M=typeof OffscreenCanvas<"u"&&new OffscreenCanvas(1,1).getContext("2d")!==null}catch{}function R(H,A){return M?new OffscreenCanvas(H,A):rS("canvas")}function C(H,A,te){let ge=1;const Ee=ot(H);if((Ee.width>te||Ee.height>te)&&(ge=te/Math.max(Ee.width,Ee.height)),ge<1)if(typeof HTMLImageElement<"u"&&H instanceof HTMLImageElement||typeof HTMLCanvasElement<"u"&&H instanceof HTMLCanvasElement||typeof ImageBitmap<"u"&&H instanceof ImageBitmap||typeof VideoFrame<"u"&&H instanceof VideoFrame){const ve=Math.floor(ge*Ee.width),rt=Math.floor(ge*Ee.height);m===void 0&&(m=R(ve,rt));const je=A?R(ve,rt):m;return je.width=ve,je.height=rt,je.getContext("2d").drawImage(H,0,0,ve,rt),dn("WebGLRenderer: Texture has been resized from ("+Ee.width+"x"+Ee.height+") to ("+ve+"x"+rt+")."),je}else return"data"in H&&dn("WebGLRenderer: Image in DataTexture is too big ("+Ee.width+"x"+Ee.height+")."),H;return H}function S(H){return H.generateMipmaps}function v(H){e.generateMipmap(H)}function T(H){return H.isWebGLCubeRenderTarget?e.TEXTURE_CUBE_MAP:H.isWebGL3DRenderTarget?e.TEXTURE_3D:H.isWebGLArrayRenderTarget||H.isCompressedArrayTexture?e.TEXTURE_2D_ARRAY:e.TEXTURE_2D}function D(H,A,te,ge,Ee=!1){if(H!==null){if(e[H]!==void 0)return e[H];dn("WebGLRenderer: Attempt to use non-existing WebGL internal format '"+H+"'")}let ve=A;if(A===e.RED&&(te===e.FLOAT&&(ve=e.R32F),te===e.HALF_FLOAT&&(ve=e.R16F),te===e.UNSIGNED_BYTE&&(ve=e.R8)),A===e.RED_INTEGER&&(te===e.UNSIGNED_BYTE&&(ve=e.R8UI),te===e.UNSIGNED_SHORT&&(ve=e.R16UI),te===e.UNSIGNED_INT&&(ve=e.R32UI),te===e.BYTE&&(ve=e.R8I),te===e.SHORT&&(ve=e.R16I),te===e.INT&&(ve=e.R32I)),A===e.RG&&(te===e.FLOAT&&(ve=e.RG32F),te===e.HALF_FLOAT&&(ve=e.RG16F),te===e.UNSIGNED_BYTE&&(ve=e.RG8)),A===e.RG_INTEGER&&(te===e.UNSIGNED_BYTE&&(ve=e.RG8UI),te===e.UNSIGNED_SHORT&&(ve=e.RG16UI),te===e.UNSIGNED_INT&&(ve=e.RG32UI),te===e.BYTE&&(ve=e.RG8I),te===e.SHORT&&(ve=e.RG16I),te===e.INT&&(ve=e.RG32I)),A===e.RGB_INTEGER&&(te===e.UNSIGNED_BYTE&&(ve=e.RGB8UI),te===e.UNSIGNED_SHORT&&(ve=e.RGB16UI),te===e.UNSIGNED_INT&&(ve=e.RGB32UI),te===e.BYTE&&(ve=e.RGB8I),te===e.SHORT&&(ve=e.RGB16I),te===e.INT&&(ve=e.RGB32I)),A===e.RGBA_INTEGER&&(te===e.UNSIGNED_BYTE&&(ve=e.RGBA8UI),te===e.UNSIGNED_SHORT&&(ve=e.RGBA16UI),te===e.UNSIGNED_INT&&(ve=e.RGBA32UI),te===e.BYTE&&(ve=e.RGBA8I),te===e.SHORT&&(ve=e.RGBA16I),te===e.INT&&(ve=e.RGBA32I)),A===e.RGB&&(te===e.UNSIGNED_INT_5_9_9_9_REV&&(ve=e.RGB9_E5),te===e.UNSIGNED_INT_10F_11F_11F_REV&&(ve=e.R11F_G11F_B10F)),A===e.RGBA){const rt=Ee?Hd:Rn.getTransfer(ge);te===e.FLOAT&&(ve=e.RGBA32F),te===e.HALF_FLOAT&&(ve=e.RGBA16F),te===e.UNSIGNED_BYTE&&(ve=rt===hn?e.SRGB8_ALPHA8:e.RGBA8),te===e.UNSIGNED_SHORT_4_4_4_4&&(ve=e.RGBA4),te===e.UNSIGNED_SHORT_5_5_5_1&&(ve=e.RGB5_A1)}return(ve===e.R16F||ve===e.R32F||ve===e.RG16F||ve===e.RG32F||ve===e.RGBA16F||ve===e.RGBA32F)&&a.get("EXT_color_buffer_float"),ve}function U(H,A){let te;return H?A===null||A===ga||A===Pr?te=e.DEPTH24_STENCIL8:A===zn?te=e.DEPTH32F_STENCIL8:A===Mo&&(te=e.DEPTH24_STENCIL8,dn("DepthTexture: 16 bit depth attachment is not supported with stencil. Using 24-bit attachment.")):A===null||A===ga||A===Pr?te=e.DEPTH_COMPONENT24:A===zn?te=e.DEPTH_COMPONENT32F:A===Mo&&(te=e.DEPTH_COMPONENT16),te}function L(H,A){return S(H)===!0||H.isFramebufferTexture&&H.minFilter!==xi&&H.minFilter!==cn?Math.log2(Math.max(A.width,A.height))+1:H.mipmaps!==void 0&&H.mipmaps.length>0?H.mipmaps.length:H.isCompressedTexture&&Array.isArray(H.image)?A.mipmaps.length:1}function N(H){const A=H.target;A.removeEventListener("dispose",N),P(A),A.isVideoTexture&&_.delete(A)}function z(H){const A=H.target;A.removeEventListener("dispose",z),y(A)}function P(H){const A=s.get(H);if(A.__webglInit===void 0)return;const te=H.source,ge=E.get(te);if(ge){const Ee=ge[A.__cacheKey];Ee.usedTimes--,Ee.usedTimes===0&&x(H),Object.keys(ge).length===0&&E.delete(te)}s.remove(H)}function x(H){const A=s.get(H);e.deleteTexture(A.__webglTexture);const te=H.source,ge=E.get(te);delete ge[A.__cacheKey],u.memory.textures--}function y(H){const A=s.get(H);if(H.depthTexture&&(H.depthTexture.dispose(),s.remove(H.depthTexture)),H.isWebGLCubeRenderTarget)for(let ge=0;ge<6;ge++){if(Array.isArray(A.__webglFramebuffer[ge]))for(let Ee=0;Ee<A.__webglFramebuffer[ge].length;Ee++)e.deleteFramebuffer(A.__webglFramebuffer[ge][Ee]);else e.deleteFramebuffer(A.__webglFramebuffer[ge]);A.__webglDepthbuffer&&e.deleteRenderbuffer(A.__webglDepthbuffer[ge])}else{if(Array.isArray(A.__webglFramebuffer))for(let ge=0;ge<A.__webglFramebuffer.length;ge++)e.deleteFramebuffer(A.__webglFramebuffer[ge]);else e.deleteFramebuffer(A.__webglFramebuffer);if(A.__webglDepthbuffer&&e.deleteRenderbuffer(A.__webglDepthbuffer),A.__webglMultisampledFramebuffer&&e.deleteFramebuffer(A.__webglMultisampledFramebuffer),A.__webglColorRenderbuffer)for(let ge=0;ge<A.__webglColorRenderbuffer.length;ge++)A.__webglColorRenderbuffer[ge]&&e.deleteRenderbuffer(A.__webglColorRenderbuffer[ge]);A.__webglDepthRenderbuffer&&e.deleteRenderbuffer(A.__webglDepthRenderbuffer)}const te=H.textures;for(let ge=0,Ee=te.length;ge<Ee;ge++){const ve=s.get(te[ge]);ve.__webglTexture&&(e.deleteTexture(ve.__webglTexture),u.memory.textures--),s.remove(te[ge])}s.remove(H)}let B=0;function Z(){B=0}function j(){const H=B;return H>=o.maxTextures&&dn("WebGLTextures: Trying to use "+H+" texture units while this GPU supports only "+o.maxTextures),B+=1,H}function W(H){const A=[];return A.push(H.wrapS),A.push(H.wrapT),A.push(H.wrapR||0),A.push(H.magFilter),A.push(H.minFilter),A.push(H.anisotropy),A.push(H.internalFormat),A.push(H.format),A.push(H.type),A.push(H.generateMipmaps),A.push(H.premultiplyAlpha),A.push(H.flipY),A.push(H.unpackAlignment),A.push(H.colorSpace),A.join()}function k(H,A){const te=s.get(H);if(H.isVideoTexture&&bt(H),H.isRenderTargetTexture===!1&&H.isExternalTexture!==!0&&H.version>0&&te.__version!==H.version){const ge=H.image;if(ge===null)dn("WebGLRenderer: Texture marked for update but no image data found.");else if(ge.complete===!1)dn("WebGLRenderer: Texture marked for update but image is incomplete");else{ce(te,H,A);return}}else H.isExternalTexture&&(te.__webglTexture=H.sourceTexture?H.sourceTexture:null);i.bindTexture(e.TEXTURE_2D,te.__webglTexture,e.TEXTURE0+A)}function G(H,A){const te=s.get(H);if(H.isRenderTargetTexture===!1&&H.version>0&&te.__version!==H.version){ce(te,H,A);return}else H.isExternalTexture&&(te.__webglTexture=H.sourceTexture?H.sourceTexture:null);i.bindTexture(e.TEXTURE_2D_ARRAY,te.__webglTexture,e.TEXTURE0+A)}function q(H,A){const te=s.get(H);if(H.isRenderTargetTexture===!1&&H.version>0&&te.__version!==H.version){ce(te,H,A);return}i.bindTexture(e.TEXTURE_3D,te.__webglTexture,e.TEXTURE0+A)}function re(H,A){const te=s.get(H);if(H.isCubeDepthTexture!==!0&&H.version>0&&te.__version!==H.version){xe(te,H,A);return}i.bindTexture(e.TEXTURE_CUBE_MAP,te.__webglTexture,e.TEXTURE0+A)}const fe={[Vl]:e.REPEAT,[Yi]:e.CLAMP_TO_EDGE,[og]:e.MIRRORED_REPEAT},pe={[xi]:e.NEAREST,[lg]:e.NEAREST_MIPMAP_NEAREST,[po]:e.NEAREST_MIPMAP_LINEAR,[cn]:e.LINEAR,[wl]:e.LINEAR_MIPMAP_NEAREST,[Cr]:e.LINEAR_MIPMAP_LINEAR},_e={[pg]:e.NEVER,[hg]:e.ALWAYS,[dg]:e.LESS,[ac]:e.LEQUAL,[fg]:e.EQUAL,[ic]:e.GEQUAL,[ug]:e.GREATER,[cg]:e.NOTEQUAL};function Me(H,A){if(A.type===zn&&a.has("OES_texture_float_linear")===!1&&(A.magFilter===cn||A.magFilter===wl||A.magFilter===po||A.magFilter===Cr||A.minFilter===cn||A.minFilter===wl||A.minFilter===po||A.minFilter===Cr)&&dn("WebGLRenderer: Unable to use linear filtering with floating point textures. OES_texture_float_linear not supported on this device."),e.texParameteri(H,e.TEXTURE_WRAP_S,fe[A.wrapS]),e.texParameteri(H,e.TEXTURE_WRAP_T,fe[A.wrapT]),(H===e.TEXTURE_3D||H===e.TEXTURE_2D_ARRAY)&&e.texParameteri(H,e.TEXTURE_WRAP_R,fe[A.wrapR]),e.texParameteri(H,e.TEXTURE_MAG_FILTER,pe[A.magFilter]),e.texParameteri(H,e.TEXTURE_MIN_FILTER,pe[A.minFilter]),A.compareFunction&&(e.texParameteri(H,e.TEXTURE_COMPARE_MODE,e.COMPARE_REF_TO_TEXTURE),e.texParameteri(H,e.TEXTURE_COMPARE_FUNC,_e[A.compareFunction])),a.has("EXT_texture_filter_anisotropic")===!0){if(A.magFilter===xi||A.minFilter!==po&&A.minFilter!==Cr||A.type===zn&&a.has("OES_texture_float_linear")===!1)return;if(A.anisotropy>1||s.get(A).__currentAnisotropy){const te=a.get("EXT_texture_filter_anisotropic");e.texParameterf(H,te.TEXTURE_MAX_ANISOTROPY_EXT,Math.min(A.anisotropy,o.getMaxAnisotropy())),s.get(A).__currentAnisotropy=A.anisotropy}}}function Ne(H,A){let te=!1;H.__webglInit===void 0&&(H.__webglInit=!0,A.addEventListener("dispose",N));const ge=A.source;let Ee=E.get(ge);Ee===void 0&&(Ee={},E.set(ge,Ee));const ve=W(A);if(ve!==H.__cacheKey){Ee[ve]===void 0&&(Ee[ve]={texture:e.createTexture(),usedTimes:0},u.memory.textures++,te=!0),Ee[ve].usedTimes++;const rt=Ee[H.__cacheKey];rt!==void 0&&(Ee[H.__cacheKey].usedTimes--,rt.usedTimes===0&&x(A)),H.__cacheKey=ve,H.__webglTexture=Ee[ve].texture}return te}function we(H,A,te){return Math.floor(Math.floor(H/te)/A)}function gt(H,A,te,ge){const ve=H.updateRanges;if(ve.length===0)i.texSubImage2D(e.TEXTURE_2D,0,0,0,A.width,A.height,te,ge,A.data);else{ve.sort((ye,Ce)=>ye.start-Ce.start);let rt=0;for(let ye=1;ye<ve.length;ye++){const Ce=ve[rt],tt=ve[ye],nt=Ce.start+Ce.count,Le=we(tt.start,A.width,4),ct=we(Ce.start,A.width,4);tt.start<=nt+1&&Le===ct&&we(tt.start+tt.count-1,A.width,4)===Le?Ce.count=Math.max(Ce.count,tt.start+tt.count-Ce.start):(++rt,ve[rt]=tt)}ve.length=rt+1;const je=e.getParameter(e.UNPACK_ROW_LENGTH),st=e.getParameter(e.UNPACK_SKIP_PIXELS),mt=e.getParameter(e.UNPACK_SKIP_ROWS);e.pixelStorei(e.UNPACK_ROW_LENGTH,A.width);for(let ye=0,Ce=ve.length;ye<Ce;ye++){const tt=ve[ye],nt=Math.floor(tt.start/4),Le=Math.ceil(tt.count/4),ct=nt%A.width,ee=Math.floor(nt/A.width),de=Le,Oe=1;e.pixelStorei(e.UNPACK_SKIP_PIXELS,ct),e.pixelStorei(e.UNPACK_SKIP_ROWS,ee),i.texSubImage2D(e.TEXTURE_2D,0,ct,ee,de,Oe,te,ge,A.data)}H.clearUpdateRanges(),e.pixelStorei(e.UNPACK_ROW_LENGTH,je),e.pixelStorei(e.UNPACK_SKIP_PIXELS,st),e.pixelStorei(e.UNPACK_SKIP_ROWS,mt)}}function ce(H,A,te){let ge=e.TEXTURE_2D;(A.isDataArrayTexture||A.isCompressedArrayTexture)&&(ge=e.TEXTURE_2D_ARRAY),A.isData3DTexture&&(ge=e.TEXTURE_3D);const Ee=Ne(H,A),ve=A.source;i.bindTexture(ge,H.__webglTexture,e.TEXTURE0+te);const rt=s.get(ve);if(ve.version!==rt.__version||Ee===!0){i.activeTexture(e.TEXTURE0+te);const je=Rn.getPrimaries(Rn.workingColorSpace),st=A.colorSpace===Da?null:Rn.getPrimaries(A.colorSpace),mt=A.colorSpace===Da||je===st?e.NONE:e.BROWSER_DEFAULT_WEBGL;e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,A.flipY),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,A.premultiplyAlpha),e.pixelStorei(e.UNPACK_ALIGNMENT,A.unpackAlignment),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,mt);let ye=C(A.image,!1,o.maxTextureSize);ye=Ft(A,ye);const Ce=c.convert(A.format,A.colorSpace),tt=c.convert(A.type);let nt=D(A.internalFormat,Ce,tt,A.colorSpace,A.isVideoTexture);Me(ge,A);let Le;const ct=A.mipmaps,ee=A.isVideoTexture!==!0,de=rt.__version===void 0||Ee===!0,Oe=ve.dataReady,Qe=L(A,ye);if(A.isDepthTexture)nt=U(A.format===er,A.type),de&&(ee?i.texStorage2D(e.TEXTURE_2D,1,nt,ye.width,ye.height):i.texImage2D(e.TEXTURE_2D,0,nt,ye.width,ye.height,0,Ce,tt,null));else if(A.isDataTexture)if(ct.length>0){ee&&de&&i.texStorage2D(e.TEXTURE_2D,Qe,nt,ct[0].width,ct[0].height);for(let De=0,Te=ct.length;De<Te;De++)Le=ct[De],ee?Oe&&i.texSubImage2D(e.TEXTURE_2D,De,0,0,Le.width,Le.height,Ce,tt,Le.data):i.texImage2D(e.TEXTURE_2D,De,nt,Le.width,Le.height,0,Ce,tt,Le.data);A.generateMipmaps=!1}else ee?(de&&i.texStorage2D(e.TEXTURE_2D,Qe,nt,ye.width,ye.height),Oe&&gt(A,ye,Ce,tt)):i.texImage2D(e.TEXTURE_2D,0,nt,ye.width,ye.height,0,Ce,tt,ye.data);else if(A.isCompressedTexture)if(A.isCompressedArrayTexture){ee&&de&&i.texStorage3D(e.TEXTURE_2D_ARRAY,Qe,nt,ct[0].width,ct[0].height,ye.depth);for(let De=0,Te=ct.length;De<Te;De++)if(Le=ct[De],A.format!==oi)if(Ce!==null)if(ee){if(Oe)if(A.layerUpdates.size>0){const ke=Em(Le.width,Le.height,A.format,A.type);for(const Et of A.layerUpdates){const kt=Le.data.subarray(Et*ke/Le.data.BYTES_PER_ELEMENT,(Et+1)*ke/Le.data.BYTES_PER_ELEMENT);i.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY,De,0,0,Et,Le.width,Le.height,1,Ce,kt)}A.clearLayerUpdates()}else i.compressedTexSubImage3D(e.TEXTURE_2D_ARRAY,De,0,0,0,Le.width,Le.height,ye.depth,Ce,Le.data)}else i.compressedTexImage3D(e.TEXTURE_2D_ARRAY,De,nt,Le.width,Le.height,ye.depth,0,Le.data,0,0);else dn("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()");else ee?Oe&&i.texSubImage3D(e.TEXTURE_2D_ARRAY,De,0,0,0,Le.width,Le.height,ye.depth,Ce,tt,Le.data):i.texImage3D(e.TEXTURE_2D_ARRAY,De,nt,Le.width,Le.height,ye.depth,0,Ce,tt,Le.data)}else{ee&&de&&i.texStorage2D(e.TEXTURE_2D,Qe,nt,ct[0].width,ct[0].height);for(let De=0,Te=ct.length;De<Te;De++)Le=ct[De],A.format!==oi?Ce!==null?ee?Oe&&i.compressedTexSubImage2D(e.TEXTURE_2D,De,0,0,Le.width,Le.height,Ce,Le.data):i.compressedTexImage2D(e.TEXTURE_2D,De,nt,Le.width,Le.height,0,Le.data):dn("WebGLRenderer: Attempt to load unsupported compressed texture format in .uploadTexture()"):ee?Oe&&i.texSubImage2D(e.TEXTURE_2D,De,0,0,Le.width,Le.height,Ce,tt,Le.data):i.texImage2D(e.TEXTURE_2D,De,nt,Le.width,Le.height,0,Ce,tt,Le.data)}else if(A.isDataArrayTexture)if(ee){if(de&&i.texStorage3D(e.TEXTURE_2D_ARRAY,Qe,nt,ye.width,ye.height,ye.depth),Oe)if(A.layerUpdates.size>0){const De=Em(ye.width,ye.height,A.format,A.type);for(const Te of A.layerUpdates){const ke=ye.data.subarray(Te*De/ye.data.BYTES_PER_ELEMENT,(Te+1)*De/ye.data.BYTES_PER_ELEMENT);i.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,Te,ye.width,ye.height,1,Ce,tt,ke)}A.clearLayerUpdates()}else i.texSubImage3D(e.TEXTURE_2D_ARRAY,0,0,0,0,ye.width,ye.height,ye.depth,Ce,tt,ye.data)}else i.texImage3D(e.TEXTURE_2D_ARRAY,0,nt,ye.width,ye.height,ye.depth,0,Ce,tt,ye.data);else if(A.isData3DTexture)ee?(de&&i.texStorage3D(e.TEXTURE_3D,Qe,nt,ye.width,ye.height,ye.depth),Oe&&i.texSubImage3D(e.TEXTURE_3D,0,0,0,0,ye.width,ye.height,ye.depth,Ce,tt,ye.data)):i.texImage3D(e.TEXTURE_3D,0,nt,ye.width,ye.height,ye.depth,0,Ce,tt,ye.data);else if(A.isFramebufferTexture){if(de)if(ee)i.texStorage2D(e.TEXTURE_2D,Qe,nt,ye.width,ye.height);else{let De=ye.width,Te=ye.height;for(let ke=0;ke<Qe;ke++)i.texImage2D(e.TEXTURE_2D,ke,nt,De,Te,0,Ce,tt,null),De>>=1,Te>>=1}}else if(ct.length>0){if(ee&&de){const De=ot(ct[0]);i.texStorage2D(e.TEXTURE_2D,Qe,nt,De.width,De.height)}for(let De=0,Te=ct.length;De<Te;De++)Le=ct[De],ee?Oe&&i.texSubImage2D(e.TEXTURE_2D,De,0,0,Ce,tt,Le):i.texImage2D(e.TEXTURE_2D,De,nt,Ce,tt,Le);A.generateMipmaps=!1}else if(ee){if(de){const De=ot(ye);i.texStorage2D(e.TEXTURE_2D,Qe,nt,De.width,De.height)}Oe&&i.texSubImage2D(e.TEXTURE_2D,0,0,0,Ce,tt,ye)}else i.texImage2D(e.TEXTURE_2D,0,nt,Ce,tt,ye);S(A)&&v(ge),rt.__version=ve.version,A.onUpdate&&A.onUpdate(A)}H.__version=A.version}function xe(H,A,te){if(A.image.length!==6)return;const ge=Ne(H,A),Ee=A.source;i.bindTexture(e.TEXTURE_CUBE_MAP,H.__webglTexture,e.TEXTURE0+te);const ve=s.get(Ee);if(Ee.version!==ve.__version||ge===!0){i.activeTexture(e.TEXTURE0+te);const rt=Rn.getPrimaries(Rn.workingColorSpace),je=A.colorSpace===Da?null:Rn.getPrimaries(A.colorSpace),st=A.colorSpace===Da||rt===je?e.NONE:e.BROWSER_DEFAULT_WEBGL;e.pixelStorei(e.UNPACK_FLIP_Y_WEBGL,A.flipY),e.pixelStorei(e.UNPACK_PREMULTIPLY_ALPHA_WEBGL,A.premultiplyAlpha),e.pixelStorei(e.UNPACK_ALIGNMENT,A.unpackAlignment),e.pixelStorei(e.UNPACK_COLORSPACE_CONVERSION_WEBGL,st);const mt=A.isCompressedTexture||A.image[0].isCompressedTexture,ye=A.image[0]&&A.image[0].isDataTexture,Ce=[];for(let Te=0;Te<6;Te++)!mt&&!ye?Ce[Te]=C(A.image[Te],!0,o.maxCubemapSize):Ce[Te]=ye?A.image[Te].image:A.image[Te],Ce[Te]=Ft(A,Ce[Te]);const tt=Ce[0],nt=c.convert(A.format,A.colorSpace),Le=c.convert(A.type),ct=D(A.internalFormat,nt,Le,A.colorSpace),ee=A.isVideoTexture!==!0,de=ve.__version===void 0||ge===!0,Oe=Ee.dataReady;let Qe=L(A,tt);Me(e.TEXTURE_CUBE_MAP,A);let De;if(mt){ee&&de&&i.texStorage2D(e.TEXTURE_CUBE_MAP,Qe,ct,tt.width,tt.height);for(let Te=0;Te<6;Te++){De=Ce[Te].mipmaps;for(let ke=0;ke<De.length;ke++){const Et=De[ke];A.format!==oi?nt!==null?ee?Oe&&i.compressedTexSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,ke,0,0,Et.width,Et.height,nt,Et.data):i.compressedTexImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,ke,ct,Et.width,Et.height,0,Et.data):dn("WebGLRenderer: Attempt to load unsupported compressed texture format in .setTextureCube()"):ee?Oe&&i.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,ke,0,0,Et.width,Et.height,nt,Le,Et.data):i.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,ke,ct,Et.width,Et.height,0,nt,Le,Et.data)}}}else{if(De=A.mipmaps,ee&&de){De.length>0&&Qe++;const Te=ot(Ce[0]);i.texStorage2D(e.TEXTURE_CUBE_MAP,Qe,ct,Te.width,Te.height)}for(let Te=0;Te<6;Te++)if(ye){ee?Oe&&i.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,0,0,0,Ce[Te].width,Ce[Te].height,nt,Le,Ce[Te].data):i.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,0,ct,Ce[Te].width,Ce[Te].height,0,nt,Le,Ce[Te].data);for(let ke=0;ke<De.length;ke++){const kt=De[ke].image[Te].image;ee?Oe&&i.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,ke+1,0,0,kt.width,kt.height,nt,Le,kt.data):i.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,ke+1,ct,kt.width,kt.height,0,nt,Le,kt.data)}}else{ee?Oe&&i.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,0,0,0,nt,Le,Ce[Te]):i.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,0,ct,nt,Le,Ce[Te]);for(let ke=0;ke<De.length;ke++){const Et=De[ke];ee?Oe&&i.texSubImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,ke+1,0,0,nt,Le,Et.image[Te]):i.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+Te,ke+1,ct,nt,Le,Et.image[Te])}}}S(A)&&v(e.TEXTURE_CUBE_MAP),ve.__version=Ee.version,A.onUpdate&&A.onUpdate(A)}H.__version=A.version}function Ge(H,A,te,ge,Ee,ve){const rt=c.convert(te.format,te.colorSpace),je=c.convert(te.type),st=D(te.internalFormat,rt,je,te.colorSpace),mt=s.get(A),ye=s.get(te);if(ye.__renderTarget=A,!mt.__hasExternalTextures){const Ce=Math.max(1,A.width>>ve),tt=Math.max(1,A.height>>ve);Ee===e.TEXTURE_3D||Ee===e.TEXTURE_2D_ARRAY?i.texImage3D(Ee,ve,st,Ce,tt,A.depth,0,rt,je,null):i.texImage2D(Ee,ve,st,Ce,tt,0,rt,je,null)}i.bindFramebuffer(e.FRAMEBUFFER,H),$t(A)?d.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,ge,Ee,ye.__webglTexture,0,Q(A)):(Ee===e.TEXTURE_2D||Ee>=e.TEXTURE_CUBE_MAP_POSITIVE_X&&Ee<=e.TEXTURE_CUBE_MAP_NEGATIVE_Z)&&e.framebufferTexture2D(e.FRAMEBUFFER,ge,Ee,ye.__webglTexture,ve),i.bindFramebuffer(e.FRAMEBUFFER,null)}function St(H,A,te){if(e.bindRenderbuffer(e.RENDERBUFFER,H),A.depthBuffer){const ge=A.depthTexture,Ee=ge&&ge.isDepthTexture?ge.type:null,ve=U(A.stencilBuffer,Ee),rt=A.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;$t(A)?d.renderbufferStorageMultisampleEXT(e.RENDERBUFFER,Q(A),ve,A.width,A.height):te?e.renderbufferStorageMultisample(e.RENDERBUFFER,Q(A),ve,A.width,A.height):e.renderbufferStorage(e.RENDERBUFFER,ve,A.width,A.height),e.framebufferRenderbuffer(e.FRAMEBUFFER,rt,e.RENDERBUFFER,H)}else{const ge=A.textures;for(let Ee=0;Ee<ge.length;Ee++){const ve=ge[Ee],rt=c.convert(ve.format,ve.colorSpace),je=c.convert(ve.type),st=D(ve.internalFormat,rt,je,ve.colorSpace);$t(A)?d.renderbufferStorageMultisampleEXT(e.RENDERBUFFER,Q(A),st,A.width,A.height):te?e.renderbufferStorageMultisample(e.RENDERBUFFER,Q(A),st,A.width,A.height):e.renderbufferStorage(e.RENDERBUFFER,st,A.width,A.height)}}e.bindRenderbuffer(e.RENDERBUFFER,null)}function Ze(H,A,te){const ge=A.isWebGLCubeRenderTarget===!0;if(i.bindFramebuffer(e.FRAMEBUFFER,H),!(A.depthTexture&&A.depthTexture.isDepthTexture))throw new Error("renderTarget.depthTexture must be an instance of THREE.DepthTexture");const Ee=s.get(A.depthTexture);if(Ee.__renderTarget=A,(!Ee.__webglTexture||A.depthTexture.image.width!==A.width||A.depthTexture.image.height!==A.height)&&(A.depthTexture.image.width=A.width,A.depthTexture.image.height=A.height,A.depthTexture.needsUpdate=!0),ge){if(Ee.__webglInit===void 0&&(Ee.__webglInit=!0,A.depthTexture.addEventListener("dispose",N)),Ee.__webglTexture===void 0){Ee.__webglTexture=e.createTexture(),i.bindTexture(e.TEXTURE_CUBE_MAP,Ee.__webglTexture),Me(e.TEXTURE_CUBE_MAP,A.depthTexture);const mt=c.convert(A.depthTexture.format),ye=c.convert(A.depthTexture.type);let Ce;A.depthTexture.format===Or?Ce=e.DEPTH_COMPONENT24:A.depthTexture.format===er&&(Ce=e.DEPTH24_STENCIL8);for(let tt=0;tt<6;tt++)e.texImage2D(e.TEXTURE_CUBE_MAP_POSITIVE_X+tt,0,Ce,A.width,A.height,0,mt,ye,null)}}else k(A.depthTexture,0);const ve=Ee.__webglTexture,rt=Q(A),je=ge?e.TEXTURE_CUBE_MAP_POSITIVE_X+te:e.TEXTURE_2D,st=A.depthTexture.format===er?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;if(A.depthTexture.format===Or)$t(A)?d.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,st,je,ve,0,rt):e.framebufferTexture2D(e.FRAMEBUFFER,st,je,ve,0);else if(A.depthTexture.format===er)$t(A)?d.framebufferTexture2DMultisampleEXT(e.FRAMEBUFFER,st,je,ve,0,rt):e.framebufferTexture2D(e.FRAMEBUFFER,st,je,ve,0);else throw new Error("Unknown depthTexture format")}function at(H){const A=s.get(H),te=H.isWebGLCubeRenderTarget===!0;if(A.__boundDepthTexture!==H.depthTexture){const ge=H.depthTexture;if(A.__depthDisposeCallback&&A.__depthDisposeCallback(),ge){const Ee=()=>{delete A.__boundDepthTexture,delete A.__depthDisposeCallback,ge.removeEventListener("dispose",Ee)};ge.addEventListener("dispose",Ee),A.__depthDisposeCallback=Ee}A.__boundDepthTexture=ge}if(H.depthTexture&&!A.__autoAllocateDepthBuffer)if(te)for(let ge=0;ge<6;ge++)Ze(A.__webglFramebuffer[ge],H,ge);else{const ge=H.texture.mipmaps;ge&&ge.length>0?Ze(A.__webglFramebuffer[0],H,0):Ze(A.__webglFramebuffer,H,0)}else if(te){A.__webglDepthbuffer=[];for(let ge=0;ge<6;ge++)if(i.bindFramebuffer(e.FRAMEBUFFER,A.__webglFramebuffer[ge]),A.__webglDepthbuffer[ge]===void 0)A.__webglDepthbuffer[ge]=e.createRenderbuffer(),St(A.__webglDepthbuffer[ge],H,!1);else{const Ee=H.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,ve=A.__webglDepthbuffer[ge];e.bindRenderbuffer(e.RENDERBUFFER,ve),e.framebufferRenderbuffer(e.FRAMEBUFFER,Ee,e.RENDERBUFFER,ve)}}else{const ge=H.texture.mipmaps;if(ge&&ge.length>0?i.bindFramebuffer(e.FRAMEBUFFER,A.__webglFramebuffer[0]):i.bindFramebuffer(e.FRAMEBUFFER,A.__webglFramebuffer),A.__webglDepthbuffer===void 0)A.__webglDepthbuffer=e.createRenderbuffer(),St(A.__webglDepthbuffer,H,!1);else{const Ee=H.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,ve=A.__webglDepthbuffer;e.bindRenderbuffer(e.RENDERBUFFER,ve),e.framebufferRenderbuffer(e.FRAMEBUFFER,Ee,e.RENDERBUFFER,ve)}}i.bindFramebuffer(e.FRAMEBUFFER,null)}function Wt(H,A,te){const ge=s.get(H);A!==void 0&&Ge(ge.__webglFramebuffer,H,H.texture,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,0),te!==void 0&&at(H)}function _t(H){const A=H.texture,te=s.get(H),ge=s.get(A);H.addEventListener("dispose",z);const Ee=H.textures,ve=H.isWebGLCubeRenderTarget===!0,rt=Ee.length>1;if(rt||(ge.__webglTexture===void 0&&(ge.__webglTexture=e.createTexture()),ge.__version=A.version,u.memory.textures++),ve){te.__webglFramebuffer=[];for(let je=0;je<6;je++)if(A.mipmaps&&A.mipmaps.length>0){te.__webglFramebuffer[je]=[];for(let st=0;st<A.mipmaps.length;st++)te.__webglFramebuffer[je][st]=e.createFramebuffer()}else te.__webglFramebuffer[je]=e.createFramebuffer()}else{if(A.mipmaps&&A.mipmaps.length>0){te.__webglFramebuffer=[];for(let je=0;je<A.mipmaps.length;je++)te.__webglFramebuffer[je]=e.createFramebuffer()}else te.__webglFramebuffer=e.createFramebuffer();if(rt)for(let je=0,st=Ee.length;je<st;je++){const mt=s.get(Ee[je]);mt.__webglTexture===void 0&&(mt.__webglTexture=e.createTexture(),u.memory.textures++)}if(H.samples>0&&$t(H)===!1){te.__webglMultisampledFramebuffer=e.createFramebuffer(),te.__webglColorRenderbuffer=[],i.bindFramebuffer(e.FRAMEBUFFER,te.__webglMultisampledFramebuffer);for(let je=0;je<Ee.length;je++){const st=Ee[je];te.__webglColorRenderbuffer[je]=e.createRenderbuffer(),e.bindRenderbuffer(e.RENDERBUFFER,te.__webglColorRenderbuffer[je]);const mt=c.convert(st.format,st.colorSpace),ye=c.convert(st.type),Ce=D(st.internalFormat,mt,ye,st.colorSpace,H.isXRRenderTarget===!0),tt=Q(H);e.renderbufferStorageMultisample(e.RENDERBUFFER,tt,Ce,H.width,H.height),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+je,e.RENDERBUFFER,te.__webglColorRenderbuffer[je])}e.bindRenderbuffer(e.RENDERBUFFER,null),H.depthBuffer&&(te.__webglDepthRenderbuffer=e.createRenderbuffer(),St(te.__webglDepthRenderbuffer,H,!0)),i.bindFramebuffer(e.FRAMEBUFFER,null)}}if(ve){i.bindTexture(e.TEXTURE_CUBE_MAP,ge.__webglTexture),Me(e.TEXTURE_CUBE_MAP,A);for(let je=0;je<6;je++)if(A.mipmaps&&A.mipmaps.length>0)for(let st=0;st<A.mipmaps.length;st++)Ge(te.__webglFramebuffer[je][st],H,A,e.COLOR_ATTACHMENT0,e.TEXTURE_CUBE_MAP_POSITIVE_X+je,st);else Ge(te.__webglFramebuffer[je],H,A,e.COLOR_ATTACHMENT0,e.TEXTURE_CUBE_MAP_POSITIVE_X+je,0);S(A)&&v(e.TEXTURE_CUBE_MAP),i.unbindTexture()}else if(rt){for(let je=0,st=Ee.length;je<st;je++){const mt=Ee[je],ye=s.get(mt);let Ce=e.TEXTURE_2D;(H.isWebGL3DRenderTarget||H.isWebGLArrayRenderTarget)&&(Ce=H.isWebGL3DRenderTarget?e.TEXTURE_3D:e.TEXTURE_2D_ARRAY),i.bindTexture(Ce,ye.__webglTexture),Me(Ce,mt),Ge(te.__webglFramebuffer,H,mt,e.COLOR_ATTACHMENT0+je,Ce,0),S(mt)&&v(Ce)}i.unbindTexture()}else{let je=e.TEXTURE_2D;if((H.isWebGL3DRenderTarget||H.isWebGLArrayRenderTarget)&&(je=H.isWebGL3DRenderTarget?e.TEXTURE_3D:e.TEXTURE_2D_ARRAY),i.bindTexture(je,ge.__webglTexture),Me(je,A),A.mipmaps&&A.mipmaps.length>0)for(let st=0;st<A.mipmaps.length;st++)Ge(te.__webglFramebuffer[st],H,A,e.COLOR_ATTACHMENT0,je,st);else Ge(te.__webglFramebuffer,H,A,e.COLOR_ATTACHMENT0,je,0);S(A)&&v(je),i.unbindTexture()}H.depthBuffer&&at(H)}function Ct(H){const A=H.textures;for(let te=0,ge=A.length;te<ge;te++){const Ee=A[te];if(S(Ee)){const ve=T(H),rt=s.get(Ee).__webglTexture;i.bindTexture(ve,rt),v(ve),i.unbindTexture()}}}const Nt=[],Tt=[];function Pt(H){if(H.samples>0){if($t(H)===!1){const A=H.textures,te=H.width,ge=H.height;let Ee=e.COLOR_BUFFER_BIT;const ve=H.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT,rt=s.get(H),je=A.length>1;if(je)for(let mt=0;mt<A.length;mt++)i.bindFramebuffer(e.FRAMEBUFFER,rt.__webglMultisampledFramebuffer),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+mt,e.RENDERBUFFER,null),i.bindFramebuffer(e.FRAMEBUFFER,rt.__webglFramebuffer),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0+mt,e.TEXTURE_2D,null,0);i.bindFramebuffer(e.READ_FRAMEBUFFER,rt.__webglMultisampledFramebuffer);const st=H.texture.mipmaps;st&&st.length>0?i.bindFramebuffer(e.DRAW_FRAMEBUFFER,rt.__webglFramebuffer[0]):i.bindFramebuffer(e.DRAW_FRAMEBUFFER,rt.__webglFramebuffer);for(let mt=0;mt<A.length;mt++){if(H.resolveDepthBuffer&&(H.depthBuffer&&(Ee|=e.DEPTH_BUFFER_BIT),H.stencilBuffer&&H.resolveStencilBuffer&&(Ee|=e.STENCIL_BUFFER_BIT)),je){e.framebufferRenderbuffer(e.READ_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.RENDERBUFFER,rt.__webglColorRenderbuffer[mt]);const ye=s.get(A[mt]).__webglTexture;e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0,e.TEXTURE_2D,ye,0)}e.blitFramebuffer(0,0,te,ge,0,0,te,ge,Ee,e.NEAREST),h===!0&&(Nt.length=0,Tt.length=0,Nt.push(e.COLOR_ATTACHMENT0+mt),H.depthBuffer&&H.resolveDepthBuffer===!1&&(Nt.push(ve),Tt.push(ve),e.invalidateFramebuffer(e.DRAW_FRAMEBUFFER,Tt)),e.invalidateFramebuffer(e.READ_FRAMEBUFFER,Nt))}if(i.bindFramebuffer(e.READ_FRAMEBUFFER,null),i.bindFramebuffer(e.DRAW_FRAMEBUFFER,null),je)for(let mt=0;mt<A.length;mt++){i.bindFramebuffer(e.FRAMEBUFFER,rt.__webglMultisampledFramebuffer),e.framebufferRenderbuffer(e.FRAMEBUFFER,e.COLOR_ATTACHMENT0+mt,e.RENDERBUFFER,rt.__webglColorRenderbuffer[mt]);const ye=s.get(A[mt]).__webglTexture;i.bindFramebuffer(e.FRAMEBUFFER,rt.__webglFramebuffer),e.framebufferTexture2D(e.DRAW_FRAMEBUFFER,e.COLOR_ATTACHMENT0+mt,e.TEXTURE_2D,ye,0)}i.bindFramebuffer(e.DRAW_FRAMEBUFFER,rt.__webglMultisampledFramebuffer)}else if(H.depthBuffer&&H.resolveDepthBuffer===!1&&h){const A=H.stencilBuffer?e.DEPTH_STENCIL_ATTACHMENT:e.DEPTH_ATTACHMENT;e.invalidateFramebuffer(e.DRAW_FRAMEBUFFER,[A])}}}function Q(H){return Math.min(o.maxSamples,H.samples)}function $t(H){const A=s.get(H);return H.samples>0&&a.has("WEBGL_multisampled_render_to_texture")===!0&&A.__useRenderToTexture!==!1}function bt(H){const A=u.render.frame;_.get(H)!==A&&(_.set(H,A),H.update())}function Ft(H,A){const te=H.colorSpace,ge=H.format,Ee=H.type;return H.isCompressedTexture===!0||H.isVideoTexture===!0||te!==oa&&te!==Da&&(Rn.getTransfer(te)===hn?(ge!==oi||Ee!==Ln)&&dn("WebGLTextures: sRGB encoded textures have to use RGBAFormat and UnsignedByteType."):_n("WebGLTextures: Unsupported texture color space:",te)),A}function ot(H){return typeof HTMLImageElement<"u"&&H instanceof HTMLImageElement?(g.width=H.naturalWidth||H.width,g.height=H.naturalHeight||H.height):typeof VideoFrame<"u"&&H instanceof VideoFrame?(g.width=H.displayWidth,g.height=H.displayHeight):(g.width=H.width,g.height=H.height),g}this.allocateTextureUnit=j,this.resetTextureUnits=Z,this.setTexture2D=k,this.setTexture2DArray=G,this.setTexture3D=q,this.setTextureCube=re,this.rebindTextures=Wt,this.setupRenderTarget=_t,this.updateRenderTargetMipmap=Ct,this.updateMultisampleRenderTarget=Pt,this.setupDepthRenderbuffer=at,this.setupFrameBufferTexture=Ge,this.useMultisampledRTT=$t,this.isReversedDepthBuffer=function(){return i.buffers.depth.getReversed()}}function t_(e,a){function i(s,o=Da){let c;const u=Rn.getTransfer(o);if(s===Ln)return e.UNSIGNED_BYTE;if(s===bd)return e.UNSIGNED_SHORT_4_4_4_4;if(s===Ad)return e.UNSIGNED_SHORT_5_5_5_1;if(s===Eg)return e.UNSIGNED_INT_5_9_9_9_REV;if(s===Sg)return e.UNSIGNED_INT_10F_11F_11F_REV;if(s===Cd)return e.BYTE;if(s===Ud)return e.SHORT;if(s===Mo)return e.UNSIGNED_SHORT;if(s===sc)return e.INT;if(s===ga)return e.UNSIGNED_INT;if(s===zn)return e.FLOAT;if(s===Un)return e.HALF_FLOAT;if(s===xg)return e.ALPHA;if(s===Tg)return e.RGB;if(s===oi)return e.RGBA;if(s===Or)return e.DEPTH_COMPONENT;if(s===er)return e.DEPTH_STENCIL;if(s===Dd)return e.RED;if(s===yd)return e.RED_INTEGER;if(s===bs)return e.RG;if(s===Md)return e.RG_INTEGER;if(s===Td)return e.RGBA_INTEGER;if(s===Nl||s===Ll||s===Ol||s===Pl)if(u===hn)if(c=a.get("WEBGL_compressed_texture_s3tc_srgb"),c!==null){if(s===Nl)return c.COMPRESSED_SRGB_S3TC_DXT1_EXT;if(s===Ll)return c.COMPRESSED_SRGB_ALPHA_S3TC_DXT1_EXT;if(s===Ol)return c.COMPRESSED_SRGB_ALPHA_S3TC_DXT3_EXT;if(s===Pl)return c.COMPRESSED_SRGB_ALPHA_S3TC_DXT5_EXT}else return null;else if(c=a.get("WEBGL_compressed_texture_s3tc"),c!==null){if(s===Nl)return c.COMPRESSED_RGB_S3TC_DXT1_EXT;if(s===Ll)return c.COMPRESSED_RGBA_S3TC_DXT1_EXT;if(s===Ol)return c.COMPRESSED_RGBA_S3TC_DXT3_EXT;if(s===Pl)return c.COMPRESSED_RGBA_S3TC_DXT5_EXT}else return null;if(s===Tf||s===Mf||s===yf||s===bf)if(c=a.get("WEBGL_compressed_texture_pvrtc"),c!==null){if(s===Tf)return c.COMPRESSED_RGB_PVRTC_4BPPV1_IMG;if(s===Mf)return c.COMPRESSED_RGB_PVRTC_2BPPV1_IMG;if(s===yf)return c.COMPRESSED_RGBA_PVRTC_4BPPV1_IMG;if(s===bf)return c.COMPRESSED_RGBA_PVRTC_2BPPV1_IMG}else return null;if(s===Af||s===Rf||s===Cf||s===Uf||s===Df||s===wf||s===Nf)if(c=a.get("WEBGL_compressed_texture_etc"),c!==null){if(s===Af||s===Rf)return u===hn?c.COMPRESSED_SRGB8_ETC2:c.COMPRESSED_RGB8_ETC2;if(s===Cf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ETC2_EAC:c.COMPRESSED_RGBA8_ETC2_EAC;if(s===Uf)return c.COMPRESSED_R11_EAC;if(s===Df)return c.COMPRESSED_SIGNED_R11_EAC;if(s===wf)return c.COMPRESSED_RG11_EAC;if(s===Nf)return c.COMPRESSED_SIGNED_RG11_EAC}else return null;if(s===Lf||s===Of||s===Pf||s===If||s===Bf||s===Ff||s===Hf||s===zf||s===Gf||s===Vf||s===Xf||s===Wf||s===kf||s===jf)if(c=a.get("WEBGL_compressed_texture_astc"),c!==null){if(s===Lf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_4x4_KHR:c.COMPRESSED_RGBA_ASTC_4x4_KHR;if(s===Of)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_5x4_KHR:c.COMPRESSED_RGBA_ASTC_5x4_KHR;if(s===Pf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_5x5_KHR:c.COMPRESSED_RGBA_ASTC_5x5_KHR;if(s===If)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_6x5_KHR:c.COMPRESSED_RGBA_ASTC_6x5_KHR;if(s===Bf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_6x6_KHR:c.COMPRESSED_RGBA_ASTC_6x6_KHR;if(s===Ff)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_8x5_KHR:c.COMPRESSED_RGBA_ASTC_8x5_KHR;if(s===Hf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_8x6_KHR:c.COMPRESSED_RGBA_ASTC_8x6_KHR;if(s===zf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_8x8_KHR:c.COMPRESSED_RGBA_ASTC_8x8_KHR;if(s===Gf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_10x5_KHR:c.COMPRESSED_RGBA_ASTC_10x5_KHR;if(s===Vf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_10x6_KHR:c.COMPRESSED_RGBA_ASTC_10x6_KHR;if(s===Xf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_10x8_KHR:c.COMPRESSED_RGBA_ASTC_10x8_KHR;if(s===Wf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_10x10_KHR:c.COMPRESSED_RGBA_ASTC_10x10_KHR;if(s===kf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_12x10_KHR:c.COMPRESSED_RGBA_ASTC_12x10_KHR;if(s===jf)return u===hn?c.COMPRESSED_SRGB8_ALPHA8_ASTC_12x12_KHR:c.COMPRESSED_RGBA_ASTC_12x12_KHR}else return null;if(s===Yf||s===qf||s===Zf)if(c=a.get("EXT_texture_compression_bptc"),c!==null){if(s===Yf)return u===hn?c.COMPRESSED_SRGB_ALPHA_BPTC_UNORM_EXT:c.COMPRESSED_RGBA_BPTC_UNORM_EXT;if(s===qf)return c.COMPRESSED_RGB_BPTC_SIGNED_FLOAT_EXT;if(s===Zf)return c.COMPRESSED_RGB_BPTC_UNSIGNED_FLOAT_EXT}else return null;if(s===Kf||s===Qf||s===Jf||s===$f)if(c=a.get("EXT_texture_compression_rgtc"),c!==null){if(s===Kf)return c.COMPRESSED_RED_RGTC1_EXT;if(s===Qf)return c.COMPRESSED_SIGNED_RED_RGTC1_EXT;if(s===Jf)return c.COMPRESSED_RED_GREEN_RGTC2_EXT;if(s===$f)return c.COMPRESSED_SIGNED_RED_GREEN_RGTC2_EXT}else return null;return s===Pr?e.UNSIGNED_INT_24_8:e[s]!==void 0?e[s]:null}return{convert:i}}const zR=`
void main() {

	gl_Position = vec4( position, 1.0 );

}`,GR=`
uniform sampler2DArray depthColor;
uniform float depthWidth;
uniform float depthHeight;

void main() {

	vec2 coord = vec2( gl_FragCoord.x / depthWidth, gl_FragCoord.y / depthHeight );

	if ( coord.x >= 1.0 ) {

		gl_FragDepth = texture( depthColor, vec3( coord.x - 1.0, coord.y, 1 ) ).r;

	} else {

		gl_FragDepth = texture( depthColor, vec3( coord.x, coord.y, 0 ) ).r;

	}

}`;class VR{constructor(){this.texture=null,this.mesh=null,this.depthNear=0,this.depthFar=0}init(a,i){if(this.texture===null){const s=new Rd(a.texture);(a.depthNear!==i.depthNear||a.depthFar!==i.depthFar)&&(this.depthNear=a.depthNear,this.depthFar=a.depthFar),this.texture=s}}getMesh(a){if(this.texture!==null&&this.mesh===null){const i=a.cameras[0].viewport,s=new On({vertexShader:zR,fragmentShader:GR,uniforms:{depthColor:{value:this.texture},depthWidth:{value:i.z},depthHeight:{value:i.w}}});this.mesh=new Oi(new Ds(20,20),s)}return this.mesh}reset(){this.texture=null,this.mesh=null}getDepthTexture(){return this.texture}}class XR extends Lo{constructor(a,i){super();const s=this;let o=null,c=1,u=null,d="local-floor",h=1,g=null,_=null,m=null,E=null,M=null,R=null;const C=typeof XRWebGLBinding<"u",S=new VR,v={},T=i.getContextAttributes();let D=null,U=null;const L=[],N=[],z=new Xt;let P=null;const x=new va;x.viewport=new qn;const y=new va;y.viewport=new qn;const B=[x,y],Z=new Xv;let j=null,W=null;this.cameraAutoUpdate=!0,this.enabled=!1,this.isPresenting=!1,this.getController=function(ce){let xe=L[ce];return xe===void 0&&(xe=new Dl,L[ce]=xe),xe.getTargetRaySpace()},this.getControllerGrip=function(ce){let xe=L[ce];return xe===void 0&&(xe=new Dl,L[ce]=xe),xe.getGripSpace()},this.getHand=function(ce){let xe=L[ce];return xe===void 0&&(xe=new Dl,L[ce]=xe),xe.getHandSpace()};function k(ce){const xe=N.indexOf(ce.inputSource);if(xe===-1)return;const Ge=L[xe];Ge!==void 0&&(Ge.update(ce.inputSource,ce.frame,g||u),Ge.dispatchEvent({type:ce.type,data:ce.inputSource}))}function G(){o.removeEventListener("select",k),o.removeEventListener("selectstart",k),o.removeEventListener("selectend",k),o.removeEventListener("squeeze",k),o.removeEventListener("squeezestart",k),o.removeEventListener("squeezeend",k),o.removeEventListener("end",G),o.removeEventListener("inputsourceschange",q);for(let ce=0;ce<L.length;ce++){const xe=N[ce];xe!==null&&(N[ce]=null,L[ce].disconnect(xe))}j=null,W=null,S.reset();for(const ce in v)delete v[ce];a.setRenderTarget(D),M=null,E=null,m=null,o=null,U=null,gt.stop(),s.isPresenting=!1,a.setPixelRatio(P),a.setSize(z.width,z.height,!1),s.dispatchEvent({type:"sessionend"})}this.setFramebufferScaleFactor=function(ce){c=ce,s.isPresenting===!0&&dn("WebXRManager: Cannot change framebuffer scale while presenting.")},this.setReferenceSpaceType=function(ce){d=ce,s.isPresenting===!0&&dn("WebXRManager: Cannot change reference space type while presenting.")},this.getReferenceSpace=function(){return g||u},this.setReferenceSpace=function(ce){g=ce},this.getBaseLayer=function(){return E!==null?E:M},this.getBinding=function(){return m===null&&C&&(m=new XRWebGLBinding(o,i)),m},this.getFrame=function(){return R},this.getSession=function(){return o},this.setSession=async function(ce){if(o=ce,o!==null){if(D=a.getRenderTarget(),o.addEventListener("select",k),o.addEventListener("selectstart",k),o.addEventListener("selectend",k),o.addEventListener("squeeze",k),o.addEventListener("squeezestart",k),o.addEventListener("squeezeend",k),o.addEventListener("end",G),o.addEventListener("inputsourceschange",q),T.xrCompatible!==!0&&await i.makeXRCompatible(),P=a.getPixelRatio(),a.getSize(z),C&&"createProjectionLayer"in XRWebGLBinding.prototype){let Ge=null,St=null,Ze=null;T.depth&&(Ze=T.stencil?i.DEPTH24_STENCIL8:i.DEPTH_COMPONENT24,Ge=T.stencil?er:Or,St=T.stencil?Pr:ga);const at={colorFormat:i.RGBA8,depthFormat:Ze,scaleFactor:c};m=this.getBinding(),E=m.createProjectionLayer(at),o.updateRenderState({layers:[E]}),a.setPixelRatio(1),a.setSize(E.textureWidth,E.textureHeight,!1),U=new xn(E.textureWidth,E.textureHeight,{format:oi,type:Ln,depthTexture:new Ir(E.textureWidth,E.textureHeight,St,void 0,void 0,void 0,void 0,void 0,void 0,Ge),stencilBuffer:T.stencil,colorSpace:a.outputColorSpace,samples:T.antialias?4:0,resolveDepthBuffer:E.ignoreDepthValues===!1,resolveStencilBuffer:E.ignoreDepthValues===!1})}else{const Ge={antialias:T.antialias,alpha:!0,depth:T.depth,stencil:T.stencil,framebufferScaleFactor:c};M=new XRWebGLLayer(o,i,Ge),o.updateRenderState({baseLayer:M}),a.setPixelRatio(1),a.setSize(M.framebufferWidth,M.framebufferHeight,!1),U=new xn(M.framebufferWidth,M.framebufferHeight,{format:oi,type:Ln,colorSpace:a.outputColorSpace,stencilBuffer:T.stencil,resolveDepthBuffer:M.ignoreDepthValues===!1,resolveStencilBuffer:M.ignoreDepthValues===!1})}U.isXRRenderTarget=!0,this.setFoveation(h),g=null,u=await o.requestReferenceSpace(d),gt.setContext(o),gt.start(),s.isPresenting=!0,s.dispatchEvent({type:"sessionstart"})}},this.getEnvironmentBlendMode=function(){if(o!==null)return o.environmentBlendMode},this.getDepthTexture=function(){return S.getDepthTexture()};function q(ce){for(let xe=0;xe<ce.removed.length;xe++){const Ge=ce.removed[xe],St=N.indexOf(Ge);St>=0&&(N[St]=null,L[St].disconnect(Ge))}for(let xe=0;xe<ce.added.length;xe++){const Ge=ce.added[xe];let St=N.indexOf(Ge);if(St===-1){for(let at=0;at<L.length;at++)if(at>=N.length){N.push(Ge),St=at;break}else if(N[at]===null){N[at]=Ge,St=at;break}if(St===-1)break}const Ze=L[St];Ze&&Ze.connect(Ge)}}const re=new et,fe=new et;function pe(ce,xe,Ge){re.setFromMatrixPosition(xe.matrixWorld),fe.setFromMatrixPosition(Ge.matrixWorld);const St=re.distanceTo(fe),Ze=xe.projectionMatrix.elements,at=Ge.projectionMatrix.elements,Wt=Ze[14]/(Ze[10]-1),_t=Ze[14]/(Ze[10]+1),Ct=(Ze[9]+1)/Ze[5],Nt=(Ze[9]-1)/Ze[5],Tt=(Ze[8]-1)/Ze[0],Pt=(at[8]+1)/at[0],Q=Wt*Tt,$t=Wt*Pt,bt=St/(-Tt+Pt),Ft=bt*-Tt;if(xe.matrixWorld.decompose(ce.position,ce.quaternion,ce.scale),ce.translateX(Ft),ce.translateZ(bt),ce.matrixWorld.compose(ce.position,ce.quaternion,ce.scale),ce.matrixWorldInverse.copy(ce.matrixWorld).invert(),Ze[10]===-1)ce.projectionMatrix.copy(xe.projectionMatrix),ce.projectionMatrixInverse.copy(xe.projectionMatrixInverse);else{const ot=Wt+bt,H=_t+bt,A=Q-Ft,te=$t+(St-Ft),ge=Ct*_t/H*ot,Ee=Nt*_t/H*ot;ce.projectionMatrix.makePerspective(A,te,ge,Ee,ot,H),ce.projectionMatrixInverse.copy(ce.projectionMatrix).invert()}}function _e(ce,xe){xe===null?ce.matrixWorld.copy(ce.matrix):ce.matrixWorld.multiplyMatrices(xe.matrixWorld,ce.matrix),ce.matrixWorldInverse.copy(ce.matrixWorld).invert()}this.updateCamera=function(ce){if(o===null)return;let xe=ce.near,Ge=ce.far;S.texture!==null&&(S.depthNear>0&&(xe=S.depthNear),S.depthFar>0&&(Ge=S.depthFar)),Z.near=y.near=x.near=xe,Z.far=y.far=x.far=Ge,(j!==Z.near||W!==Z.far)&&(o.updateRenderState({depthNear:Z.near,depthFar:Z.far}),j=Z.near,W=Z.far),Z.layers.mask=ce.layers.mask|6,x.layers.mask=Z.layers.mask&3,y.layers.mask=Z.layers.mask&5;const St=ce.parent,Ze=Z.cameras;_e(Z,St);for(let at=0;at<Ze.length;at++)_e(Ze[at],St);Ze.length===2?pe(Z,x,y):Z.projectionMatrix.copy(x.projectionMatrix),Me(ce,Z,St)};function Me(ce,xe,Ge){Ge===null?ce.matrix.copy(xe.matrixWorld):(ce.matrix.copy(Ge.matrixWorld),ce.matrix.invert(),ce.matrix.multiply(xe.matrixWorld)),ce.matrix.decompose(ce.position,ce.quaternion,ce.scale),ce.updateMatrixWorld(!0),ce.projectionMatrix.copy(xe.projectionMatrix),ce.projectionMatrixInverse.copy(xe.projectionMatrixInverse),ce.isPerspectiveCamera&&(ce.fov=iS*2*Math.atan(1/ce.projectionMatrix.elements[5]),ce.zoom=1)}this.getCamera=function(){return Z},this.getFoveation=function(){if(!(E===null&&M===null))return h},this.setFoveation=function(ce){h=ce,E!==null&&(E.fixedFoveation=ce),M!==null&&M.fixedFoveation!==void 0&&(M.fixedFoveation=ce)},this.hasDepthSensing=function(){return S.texture!==null},this.getDepthSensingMesh=function(){return S.getMesh(Z)},this.getCameraTexture=function(ce){return v[ce]};let Ne=null;function we(ce,xe){if(_=xe.getViewerPose(g||u),R=xe,_!==null){const Ge=_.views;M!==null&&(a.setRenderTargetFramebuffer(U,M.framebuffer),a.setRenderTarget(U));let St=!1;Ge.length!==Z.cameras.length&&(Z.cameras.length=0,St=!0);for(let _t=0;_t<Ge.length;_t++){const Ct=Ge[_t];let Nt=null;if(M!==null)Nt=M.getViewport(Ct);else{const Pt=m.getViewSubImage(E,Ct);Nt=Pt.viewport,_t===0&&(a.setRenderTargetTextures(U,Pt.colorTexture,Pt.depthStencilTexture),a.setRenderTarget(U))}let Tt=B[_t];Tt===void 0&&(Tt=new va,Tt.layers.enable(_t),Tt.viewport=new qn,B[_t]=Tt),Tt.matrix.fromArray(Ct.transform.matrix),Tt.matrix.decompose(Tt.position,Tt.quaternion,Tt.scale),Tt.projectionMatrix.fromArray(Ct.projectionMatrix),Tt.projectionMatrixInverse.copy(Tt.projectionMatrix).invert(),Tt.viewport.set(Nt.x,Nt.y,Nt.width,Nt.height),_t===0&&(Z.matrix.copy(Tt.matrix),Z.matrix.decompose(Z.position,Z.quaternion,Z.scale)),St===!0&&Z.cameras.push(Tt)}const Ze=o.enabledFeatures;if(Ze&&Ze.includes("depth-sensing")&&o.depthUsage=="gpu-optimized"&&C){m=s.getBinding();const _t=m.getDepthInformation(Ge[0]);_t&&_t.isValid&&_t.texture&&S.init(_t,o.renderState)}if(Ze&&Ze.includes("camera-access")&&C){a.state.unbindTexture(),m=s.getBinding();for(let _t=0;_t<Ge.length;_t++){const Ct=Ge[_t].camera;if(Ct){let Nt=v[Ct];Nt||(Nt=new Rd,v[Ct]=Nt);const Tt=m.getCameraImage(Ct);Nt.sourceTexture=Tt}}}}for(let Ge=0;Ge<L.length;Ge++){const St=N[Ge],Ze=L[Ge];St!==null&&Ze!==void 0&&Ze.update(St,xe,g||u)}Ne&&Ne(ce,xe),xe.detectedPlanes&&s.dispatchEvent({type:"planesdetected",data:xe}),R=null}const gt=new Kg;gt.setAnimationLoop(we),this.setAnimationLoop=function(ce){Ne=ce},this.dispose=function(){}}}const yr=new lc,WR=new ir;function kR(e,a){function i(S,v){S.matrixAutoUpdate===!0&&S.updateMatrix(),v.value.copy(S.matrix)}function s(S,v){v.color.getRGB(S.fogColor.value,Cg(e)),v.isFog?(S.fogNear.value=v.near,S.fogFar.value=v.far):v.isFogExp2&&(S.fogDensity.value=v.density)}function o(S,v,T,D,U){v.isMeshBasicMaterial||v.isMeshLambertMaterial?c(S,v):v.isMeshToonMaterial?(c(S,v),m(S,v)):v.isMeshPhongMaterial?(c(S,v),_(S,v)):v.isMeshStandardMaterial?(c(S,v),E(S,v),v.isMeshPhysicalMaterial&&M(S,v,U)):v.isMeshMatcapMaterial?(c(S,v),R(S,v)):v.isMeshDepthMaterial?c(S,v):v.isMeshDistanceMaterial?(c(S,v),C(S,v)):v.isMeshNormalMaterial?c(S,v):v.isLineBasicMaterial?(u(S,v),v.isLineDashedMaterial&&d(S,v)):v.isPointsMaterial?h(S,v,T,D):v.isSpriteMaterial?g(S,v):v.isShadowMaterial?(S.color.value.copy(v.color),S.opacity.value=v.opacity):v.isShaderMaterial&&(v.uniformsNeedUpdate=!1)}function c(S,v){S.opacity.value=v.opacity,v.color&&S.diffuse.value.copy(v.color),v.emissive&&S.emissive.value.copy(v.emissive).multiplyScalar(v.emissiveIntensity),v.map&&(S.map.value=v.map,i(v.map,S.mapTransform)),v.alphaMap&&(S.alphaMap.value=v.alphaMap,i(v.alphaMap,S.alphaMapTransform)),v.bumpMap&&(S.bumpMap.value=v.bumpMap,i(v.bumpMap,S.bumpMapTransform),S.bumpScale.value=v.bumpScale,v.side===ti&&(S.bumpScale.value*=-1)),v.normalMap&&(S.normalMap.value=v.normalMap,i(v.normalMap,S.normalMapTransform),S.normalScale.value.copy(v.normalScale),v.side===ti&&S.normalScale.value.negate()),v.displacementMap&&(S.displacementMap.value=v.displacementMap,i(v.displacementMap,S.displacementMapTransform),S.displacementScale.value=v.displacementScale,S.displacementBias.value=v.displacementBias),v.emissiveMap&&(S.emissiveMap.value=v.emissiveMap,i(v.emissiveMap,S.emissiveMapTransform)),v.specularMap&&(S.specularMap.value=v.specularMap,i(v.specularMap,S.specularMapTransform)),v.alphaTest>0&&(S.alphaTest.value=v.alphaTest);const T=a.get(v),D=T.envMap,U=T.envMapRotation;D&&(S.envMap.value=D,yr.copy(U),yr.x*=-1,yr.y*=-1,yr.z*=-1,D.isCubeTexture&&D.isRenderTargetTexture===!1&&(yr.y*=-1,yr.z*=-1),S.envMapRotation.value.setFromMatrix4(WR.makeRotationFromEuler(yr)),S.flipEnvMap.value=D.isCubeTexture&&D.isRenderTargetTexture===!1?-1:1,S.reflectivity.value=v.reflectivity,S.ior.value=v.ior,S.refractionRatio.value=v.refractionRatio),v.lightMap&&(S.lightMap.value=v.lightMap,S.lightMapIntensity.value=v.lightMapIntensity,i(v.lightMap,S.lightMapTransform)),v.aoMap&&(S.aoMap.value=v.aoMap,S.aoMapIntensity.value=v.aoMapIntensity,i(v.aoMap,S.aoMapTransform))}function u(S,v){S.diffuse.value.copy(v.color),S.opacity.value=v.opacity,v.map&&(S.map.value=v.map,i(v.map,S.mapTransform))}function d(S,v){S.dashSize.value=v.dashSize,S.totalSize.value=v.dashSize+v.gapSize,S.scale.value=v.scale}function h(S,v,T,D){S.diffuse.value.copy(v.color),S.opacity.value=v.opacity,S.size.value=v.size*T,S.scale.value=D*.5,v.map&&(S.map.value=v.map,i(v.map,S.uvTransform)),v.alphaMap&&(S.alphaMap.value=v.alphaMap,i(v.alphaMap,S.alphaMapTransform)),v.alphaTest>0&&(S.alphaTest.value=v.alphaTest)}function g(S,v){S.diffuse.value.copy(v.color),S.opacity.value=v.opacity,S.rotation.value=v.rotation,v.map&&(S.map.value=v.map,i(v.map,S.mapTransform)),v.alphaMap&&(S.alphaMap.value=v.alphaMap,i(v.alphaMap,S.alphaMapTransform)),v.alphaTest>0&&(S.alphaTest.value=v.alphaTest)}function _(S,v){S.specular.value.copy(v.specular),S.shininess.value=Math.max(v.shininess,1e-4)}function m(S,v){v.gradientMap&&(S.gradientMap.value=v.gradientMap)}function E(S,v){S.metalness.value=v.metalness,v.metalnessMap&&(S.metalnessMap.value=v.metalnessMap,i(v.metalnessMap,S.metalnessMapTransform)),S.roughness.value=v.roughness,v.roughnessMap&&(S.roughnessMap.value=v.roughnessMap,i(v.roughnessMap,S.roughnessMapTransform)),v.envMap&&(S.envMapIntensity.value=v.envMapIntensity)}function M(S,v,T){S.ior.value=v.ior,v.sheen>0&&(S.sheenColor.value.copy(v.sheenColor).multiplyScalar(v.sheen),S.sheenRoughness.value=v.sheenRoughness,v.sheenColorMap&&(S.sheenColorMap.value=v.sheenColorMap,i(v.sheenColorMap,S.sheenColorMapTransform)),v.sheenRoughnessMap&&(S.sheenRoughnessMap.value=v.sheenRoughnessMap,i(v.sheenRoughnessMap,S.sheenRoughnessMapTransform))),v.clearcoat>0&&(S.clearcoat.value=v.clearcoat,S.clearcoatRoughness.value=v.clearcoatRoughness,v.clearcoatMap&&(S.clearcoatMap.value=v.clearcoatMap,i(v.clearcoatMap,S.clearcoatMapTransform)),v.clearcoatRoughnessMap&&(S.clearcoatRoughnessMap.value=v.clearcoatRoughnessMap,i(v.clearcoatRoughnessMap,S.clearcoatRoughnessMapTransform)),v.clearcoatNormalMap&&(S.clearcoatNormalMap.value=v.clearcoatNormalMap,i(v.clearcoatNormalMap,S.clearcoatNormalMapTransform),S.clearcoatNormalScale.value.copy(v.clearcoatNormalScale),v.side===ti&&S.clearcoatNormalScale.value.negate())),v.dispersion>0&&(S.dispersion.value=v.dispersion),v.iridescence>0&&(S.iridescence.value=v.iridescence,S.iridescenceIOR.value=v.iridescenceIOR,S.iridescenceThicknessMinimum.value=v.iridescenceThicknessRange[0],S.iridescenceThicknessMaximum.value=v.iridescenceThicknessRange[1],v.iridescenceMap&&(S.iridescenceMap.value=v.iridescenceMap,i(v.iridescenceMap,S.iridescenceMapTransform)),v.iridescenceThicknessMap&&(S.iridescenceThicknessMap.value=v.iridescenceThicknessMap,i(v.iridescenceThicknessMap,S.iridescenceThicknessMapTransform))),v.transmission>0&&(S.transmission.value=v.transmission,S.transmissionSamplerMap.value=T.texture,S.transmissionSamplerSize.value.set(T.width,T.height),v.transmissionMap&&(S.transmissionMap.value=v.transmissionMap,i(v.transmissionMap,S.transmissionMapTransform)),S.thickness.value=v.thickness,v.thicknessMap&&(S.thicknessMap.value=v.thicknessMap,i(v.thicknessMap,S.thicknessMapTransform)),S.attenuationDistance.value=v.attenuationDistance,S.attenuationColor.value.copy(v.attenuationColor)),v.anisotropy>0&&(S.anisotropyVector.value.set(v.anisotropy*Math.cos(v.anisotropyRotation),v.anisotropy*Math.sin(v.anisotropyRotation)),v.anisotropyMap&&(S.anisotropyMap.value=v.anisotropyMap,i(v.anisotropyMap,S.anisotropyMapTransform))),S.specularIntensity.value=v.specularIntensity,S.specularColor.value.copy(v.specularColor),v.specularColorMap&&(S.specularColorMap.value=v.specularColorMap,i(v.specularColorMap,S.specularColorMapTransform)),v.specularIntensityMap&&(S.specularIntensityMap.value=v.specularIntensityMap,i(v.specularIntensityMap,S.specularIntensityMapTransform))}function R(S,v){v.matcap&&(S.matcap.value=v.matcap)}function C(S,v){const T=a.get(v).light;S.referencePosition.value.setFromMatrixPosition(T.matrixWorld),S.nearDistance.value=T.shadow.camera.near,S.farDistance.value=T.shadow.camera.far}return{refreshFogUniforms:s,refreshMaterialUniforms:o}}function jR(e,a,i,s){let o={},c={},u=[];const d=e.getParameter(e.MAX_UNIFORM_BUFFER_BINDINGS);function h(T,D){const U=D.program;s.uniformBlockBinding(T,U)}function g(T,D){let U=o[T.id];U===void 0&&(R(T),U=_(T),o[T.id]=U,T.addEventListener("dispose",S));const L=D.program;s.updateUBOMapping(T,L);const N=a.render.frame;c[T.id]!==N&&(E(T),c[T.id]=N)}function _(T){const D=m();T.__bindingPointIndex=D;const U=e.createBuffer(),L=T.__size,N=T.usage;return e.bindBuffer(e.UNIFORM_BUFFER,U),e.bufferData(e.UNIFORM_BUFFER,L,N),e.bindBuffer(e.UNIFORM_BUFFER,null),e.bindBufferBase(e.UNIFORM_BUFFER,D,U),U}function m(){for(let T=0;T<d;T++)if(u.indexOf(T)===-1)return u.push(T),T;return _n("WebGLRenderer: Maximum number of simultaneously usable uniforms groups reached."),0}function E(T){const D=o[T.id],U=T.uniforms,L=T.__cache;e.bindBuffer(e.UNIFORM_BUFFER,D);for(let N=0,z=U.length;N<z;N++){const P=Array.isArray(U[N])?U[N]:[U[N]];for(let x=0,y=P.length;x<y;x++){const B=P[x];if(M(B,N,x,L)===!0){const Z=B.__offset,j=Array.isArray(B.value)?B.value:[B.value];let W=0;for(let k=0;k<j.length;k++){const G=j[k],q=C(G);typeof G=="number"||typeof G=="boolean"?(B.__data[0]=G,e.bufferSubData(e.UNIFORM_BUFFER,Z+W,B.__data)):G.isMatrix3?(B.__data[0]=G.elements[0],B.__data[1]=G.elements[1],B.__data[2]=G.elements[2],B.__data[3]=0,B.__data[4]=G.elements[3],B.__data[5]=G.elements[4],B.__data[6]=G.elements[5],B.__data[7]=0,B.__data[8]=G.elements[6],B.__data[9]=G.elements[7],B.__data[10]=G.elements[8],B.__data[11]=0):(G.toArray(B.__data,W),W+=q.storage/Float32Array.BYTES_PER_ELEMENT)}e.bufferSubData(e.UNIFORM_BUFFER,Z,B.__data)}}}e.bindBuffer(e.UNIFORM_BUFFER,null)}function M(T,D,U,L){const N=T.value,z=D+"_"+U;if(L[z]===void 0)return typeof N=="number"||typeof N=="boolean"?L[z]=N:L[z]=N.clone(),!0;{const P=L[z];if(typeof N=="number"||typeof N=="boolean"){if(P!==N)return L[z]=N,!0}else if(P.equals(N)===!1)return P.copy(N),!0}return!1}function R(T){const D=T.uniforms;let U=0;const L=16;for(let z=0,P=D.length;z<P;z++){const x=Array.isArray(D[z])?D[z]:[D[z]];for(let y=0,B=x.length;y<B;y++){const Z=x[y],j=Array.isArray(Z.value)?Z.value:[Z.value];for(let W=0,k=j.length;W<k;W++){const G=j[W],q=C(G),re=U%L,fe=re%q.boundary,pe=re+fe;U+=fe,pe!==0&&L-pe<q.storage&&(U+=L-pe),Z.__data=new Float32Array(q.storage/Float32Array.BYTES_PER_ELEMENT),Z.__offset=U,U+=q.storage}}}const N=U%L;return N>0&&(U+=L-N),T.__size=U,T.__cache={},this}function C(T){const D={boundary:0,storage:0};return typeof T=="number"||typeof T=="boolean"?(D.boundary=4,D.storage=4):T.isVector2?(D.boundary=8,D.storage=8):T.isVector3||T.isColor?(D.boundary=16,D.storage=12):T.isVector4?(D.boundary=16,D.storage=16):T.isMatrix3?(D.boundary=48,D.storage=48):T.isMatrix4?(D.boundary=64,D.storage=64):T.isTexture?dn("WebGLRenderer: Texture samplers can not be part of an uniforms group."):dn("WebGLRenderer: Unsupported uniform value type.",T),D}function S(T){const D=T.target;D.removeEventListener("dispose",S);const U=u.indexOf(D.__bindingPointIndex);u.splice(U,1),e.deleteBuffer(o[D.id]),delete o[D.id],delete c[D.id]}function v(){for(const T in o)e.deleteBuffer(o[T]);u=[],o={},c={}}return{bind:h,update:g,dispose:v}}const YR=new Uint16Array([12469,15057,12620,14925,13266,14620,13807,14376,14323,13990,14545,13625,14713,13328,14840,12882,14931,12528,14996,12233,15039,11829,15066,11525,15080,11295,15085,10976,15082,10705,15073,10495,13880,14564,13898,14542,13977,14430,14158,14124,14393,13732,14556,13410,14702,12996,14814,12596,14891,12291,14937,11834,14957,11489,14958,11194,14943,10803,14921,10506,14893,10278,14858,9960,14484,14039,14487,14025,14499,13941,14524,13740,14574,13468,14654,13106,14743,12678,14818,12344,14867,11893,14889,11509,14893,11180,14881,10751,14852,10428,14812,10128,14765,9754,14712,9466,14764,13480,14764,13475,14766,13440,14766,13347,14769,13070,14786,12713,14816,12387,14844,11957,14860,11549,14868,11215,14855,10751,14825,10403,14782,10044,14729,9651,14666,9352,14599,9029,14967,12835,14966,12831,14963,12804,14954,12723,14936,12564,14917,12347,14900,11958,14886,11569,14878,11247,14859,10765,14828,10401,14784,10011,14727,9600,14660,9289,14586,8893,14508,8533,15111,12234,15110,12234,15104,12216,15092,12156,15067,12010,15028,11776,14981,11500,14942,11205,14902,10752,14861,10393,14812,9991,14752,9570,14682,9252,14603,8808,14519,8445,14431,8145,15209,11449,15208,11451,15202,11451,15190,11438,15163,11384,15117,11274,15055,10979,14994,10648,14932,10343,14871,9936,14803,9532,14729,9218,14645,8742,14556,8381,14461,8020,14365,7603,15273,10603,15272,10607,15267,10619,15256,10631,15231,10614,15182,10535,15118,10389,15042,10167,14963,9787,14883,9447,14800,9115,14710,8665,14615,8318,14514,7911,14411,7507,14279,7198,15314,9675,15313,9683,15309,9712,15298,9759,15277,9797,15229,9773,15166,9668,15084,9487,14995,9274,14898,8910,14800,8539,14697,8234,14590,7790,14479,7409,14367,7067,14178,6621,15337,8619,15337,8631,15333,8677,15325,8769,15305,8871,15264,8940,15202,8909,15119,8775,15022,8565,14916,8328,14804,8009,14688,7614,14569,7287,14448,6888,14321,6483,14088,6171,15350,7402,15350,7419,15347,7480,15340,7613,15322,7804,15287,7973,15229,8057,15148,8012,15046,7846,14933,7611,14810,7357,14682,7069,14552,6656,14421,6316,14251,5948,14007,5528,15356,5942,15356,5977,15353,6119,15348,6294,15332,6551,15302,6824,15249,7044,15171,7122,15070,7050,14949,6861,14818,6611,14679,6349,14538,6067,14398,5651,14189,5311,13935,4958,15359,4123,15359,4153,15356,4296,15353,4646,15338,5160,15311,5508,15263,5829,15188,6042,15088,6094,14966,6001,14826,5796,14678,5543,14527,5287,14377,4985,14133,4586,13869,4257,15360,1563,15360,1642,15358,2076,15354,2636,15341,3350,15317,4019,15273,4429,15203,4732,15105,4911,14981,4932,14836,4818,14679,4621,14517,4386,14359,4156,14083,3795,13808,3437,15360,122,15360,137,15358,285,15355,636,15344,1274,15322,2177,15281,2765,15215,3223,15120,3451,14995,3569,14846,3567,14681,3466,14511,3305,14344,3121,14037,2800,13753,2467,15360,0,15360,1,15359,21,15355,89,15346,253,15325,479,15287,796,15225,1148,15133,1492,15008,1749,14856,1882,14685,1886,14506,1783,14324,1608,13996,1398,13702,1183]);let da=null;function qR(){return da===null&&(da=new xd(YR,16,16,bs,Un),da.name="DFG_LUT",da.minFilter=cn,da.magFilter=cn,da.wrapS=Yi,da.wrapT=Yi,da.generateMipmaps=!1,da.needsUpdate=!0),da}class Yd{constructor(a={}){const{canvas:i=Gv(),context:s=null,depth:o=!0,stencil:c=!1,alpha:u=!1,antialias:d=!1,premultipliedAlpha:h=!0,preserveDrawingBuffer:g=!1,powerPreference:_="default",failIfMajorPerformanceCaveat:m=!1,reversedDepthBuffer:E=!1,outputBufferType:M=Ln}=a;this.isWebGLRenderer=!0;let R;if(s!==null){if(typeof WebGLRenderingContext<"u"&&s instanceof WebGLRenderingContext)throw new Error("THREE.WebGLRenderer: WebGL 1 is not supported since r163.");R=s.getContextAttributes().alpha}else R=u;const C=M,S=new Set([Td,Md,yd]),v=new Set([Ln,ga,Mo,Pr,bd,Ad]),T=new Uint32Array(4),D=new Int32Array(4);let U=null,L=null;const N=[],z=[];let P=null;this.domElement=i,this.debug={checkShaderErrors:!0,onShaderError:null},this.autoClear=!0,this.autoClearColor=!0,this.autoClearDepth=!0,this.autoClearStencil=!0,this.sortObjects=!0,this.clippingPlanes=[],this.localClippingEnabled=!1,this.toneMapping=Li,this.toneMappingExposure=1,this.transmissionResolutionScale=1;const x=this;let y=!1;this._outputColorSpace=Cn;let B=0,Z=0,j=null,W=-1,k=null;const G=new qn,q=new qn;let re=null;const fe=new xt(0);let pe=0,_e=i.width,Me=i.height,Ne=1,we=null,gt=null;const ce=new qn(0,0,_e,Me),xe=new qn(0,0,_e,Me);let Ge=!1;const St=new Sd;let Ze=!1,at=!1;const Wt=new ir,_t=new et,Ct=new qn,Nt={background:null,fog:null,environment:null,overrideMaterial:null,isScene:!0};let Tt=!1;function Pt(){return j===null?Ne:1}let Q=s;function $t(w,V){return i.getContext(w,V)}try{const w={alpha:!0,depth:o,stencil:c,antialias:d,premultipliedAlpha:h,preserveDrawingBuffer:g,powerPreference:_,failIfMajorPerformanceCaveat:m};if("setAttribute"in i&&i.setAttribute("data-engine",`three.js r${Us}`),i.addEventListener("webglcontextlost",Et,!1),i.addEventListener("webglcontextrestored",kt,!1),i.addEventListener("webglcontextcreationerror",Vt,!1),Q===null){const V="webgl2";if(Q=$t(V,w),Q===null)throw $t(V)?new Error("Error creating WebGL context with your selected attributes."):new Error("Error creating WebGL context.")}}catch(w){throw _n("WebGLRenderer: "+w.message),w}let bt,Ft,ot,H,A,te,ge,Ee,ve,rt,je,st,mt,ye,Ce,tt,nt,Le,ct,ee,de,Oe,Qe,De;function Te(){bt=new Zb(Q),bt.init(),Oe=new t_(Q,bt),Ft=new zb(Q,bt,a,Oe),ot=new FR(Q,bt),Ft.reversedDepthBuffer&&E&&ot.buffers.depth.setReversed(!0),H=new Jb(Q),A=new MR,te=new HR(Q,bt,ot,A,Ft,Oe,H),ge=new Vb(x),Ee=new qb(x),ve=new ny(Q),Qe=new Fb(Q,ve),rt=new Kb(Q,ve,H,Qe),je=new eA(Q,rt,ve,H),ct=new $b(Q,Ft,te),tt=new Gb(A),st=new TR(x,ge,Ee,bt,Ft,Qe,tt),mt=new kR(x,A),ye=new bR,Ce=new wR(bt),Le=new Bb(x,ge,Ee,ot,je,R,h),nt=new IR(x,je,Ft),De=new jR(Q,H,Ft,ot),ee=new Hb(Q,bt,H),de=new Qb(Q,bt,H),H.programs=st.programs,x.capabilities=Ft,x.extensions=bt,x.properties=A,x.renderLists=ye,x.shadowMap=nt,x.state=ot,x.info=H}Te(),C!==Ln&&(P=new nA(C,i.width,i.height,o,c));const ke=new XR(x,Q);this.xr=ke,this.getContext=function(){return Q},this.getContextAttributes=function(){return Q.getContextAttributes()},this.forceContextLoss=function(){const w=bt.get("WEBGL_lose_context");w&&w.loseContext()},this.forceContextRestore=function(){const w=bt.get("WEBGL_lose_context");w&&w.restoreContext()},this.getPixelRatio=function(){return Ne},this.setPixelRatio=function(w){w!==void 0&&(Ne=w,this.setSize(_e,Me,!1))},this.getSize=function(w){return w.set(_e,Me)},this.setSize=function(w,V,$=!0){if(ke.isPresenting){dn("WebGLRenderer: Can't change size while VR device is presenting.");return}_e=w,Me=V,i.width=Math.floor(w*Ne),i.height=Math.floor(V*Ne),$===!0&&(i.style.width=w+"px",i.style.height=V+"px"),P!==null&&P.setSize(i.width,i.height),this.setViewport(0,0,w,V)},this.getDrawingBufferSize=function(w){return w.set(_e*Ne,Me*Ne).floor()},this.setDrawingBufferSize=function(w,V,$){_e=w,Me=V,Ne=$,i.width=Math.floor(w*$),i.height=Math.floor(V*$),this.setViewport(0,0,w,V)},this.setEffects=function(w){if(C===Ln){console.error("THREE.WebGLRenderer: setEffects() requires outputBufferType set to HalfFloatType or FloatType.");return}if(w){for(let V=0;V<w.length;V++)if(w[V].isOutputPass===!0){console.warn("THREE.WebGLRenderer: OutputPass is not needed in setEffects(). Tone mapping and color space conversion are applied automatically.");break}}P.setEffects(w||[])},this.getCurrentViewport=function(w){return w.copy(G)},this.getViewport=function(w){return w.copy(ce)},this.setViewport=function(w,V,$,ne){w.isVector4?ce.set(w.x,w.y,w.z,w.w):ce.set(w,V,$,ne),ot.viewport(G.copy(ce).multiplyScalar(Ne).round())},this.getScissor=function(w){return w.copy(xe)},this.setScissor=function(w,V,$,ne){w.isVector4?xe.set(w.x,w.y,w.z,w.w):xe.set(w,V,$,ne),ot.scissor(q.copy(xe).multiplyScalar(Ne).round())},this.getScissorTest=function(){return Ge},this.setScissorTest=function(w){ot.setScissorTest(Ge=w)},this.setOpaqueSort=function(w){we=w},this.setTransparentSort=function(w){gt=w},this.getClearColor=function(w){return w.copy(Le.getClearColor())},this.setClearColor=function(){Le.setClearColor(...arguments)},this.getClearAlpha=function(){return Le.getClearAlpha()},this.setClearAlpha=function(){Le.setClearAlpha(...arguments)},this.clear=function(w=!0,V=!0,$=!0){let ne=0;if(w){let J=!1;if(j!==null){const be=j.texture.format;J=S.has(be)}if(J){const be=j.texture.type,Ie=v.has(be),Be=Le.getClearColor(),Ye=Le.getClearAlpha(),We=Be.r,ut=Be.g,qe=Be.b;Ie?(T[0]=We,T[1]=ut,T[2]=qe,T[3]=Ye,Q.clearBufferuiv(Q.COLOR,0,T)):(D[0]=We,D[1]=ut,D[2]=qe,D[3]=Ye,Q.clearBufferiv(Q.COLOR,0,D))}else ne|=Q.COLOR_BUFFER_BIT}V&&(ne|=Q.DEPTH_BUFFER_BIT),$&&(ne|=Q.STENCIL_BUFFER_BIT,this.state.buffers.stencil.setMask(4294967295)),Q.clear(ne)},this.clearColor=function(){this.clear(!0,!1,!1)},this.clearDepth=function(){this.clear(!1,!0,!1)},this.clearStencil=function(){this.clear(!1,!1,!0)},this.dispose=function(){i.removeEventListener("webglcontextlost",Et,!1),i.removeEventListener("webglcontextrestored",kt,!1),i.removeEventListener("webglcontextcreationerror",Vt,!1),Le.dispose(),ye.dispose(),Ce.dispose(),A.dispose(),ge.dispose(),Ee.dispose(),je.dispose(),Qe.dispose(),De.dispose(),st.dispose(),ke.dispose(),ke.removeEventListener("sessionstart",Ki),ke.removeEventListener("sessionend",Kn),vt.stop()};function Et(w){w.preventDefault(),Ef("WebGLRenderer: Context Lost."),y=!0}function kt(){Ef("WebGLRenderer: Context Restored."),y=!1;const w=H.autoReset,V=nt.enabled,$=nt.autoUpdate,ne=nt.needsUpdate,J=nt.type;Te(),H.autoReset=w,nt.enabled=V,nt.autoUpdate=$,nt.needsUpdate=ne,nt.type=J}function Vt(w){_n("WebGLRenderer: A WebGL context could not be created. Reason: ",w.statusMessage)}function ci(w){const V=w.target;V.removeEventListener("dispose",ci),mi(V)}function mi(w){Vr(w),A.remove(w)}function Vr(w){const V=A.get(w).programs;V!==void 0&&(V.forEach(function($){st.releaseProgram($)}),w.isShaderMaterial&&st.releaseShaderCache(w))}this.renderBufferDirect=function(w,V,$,ne,J,be){V===null&&(V=Nt);const Ie=J.isMesh&&J.matrixWorld.determinant()<0,Be=Fe(w,V,$,ne,J);ot.setMaterial(ne,Ie);let Ye=$.index,We=1;if(ne.wireframe===!0){if(Ye=rt.getWireframeAttribute($),Ye===void 0)return;We=2}const ut=$.drawRange,qe=$.attributes.position;let ft=ut.start*We,Lt=(ut.start+ut.count)*We;be!==null&&(ft=Math.max(ft,be.start*We),Lt=Math.min(Lt,(be.start+be.count)*We)),Ye!==null?(ft=Math.max(ft,0),Lt=Math.min(Lt,Ye.count)):qe!=null&&(ft=Math.max(ft,0),Lt=Math.min(Lt,qe.count));const en=Lt-ft;if(en<0||en===1/0)return;Qe.setup(J,ne,Be,$,Ye);let Bt,dt=ee;if(Ye!==null&&(Bt=ve.get(Ye),dt=de,dt.setIndex(Bt)),J.isMesh)ne.wireframe===!0?(ot.setLineWidth(ne.wireframeLinewidth*Pt()),dt.setMode(Q.LINES)):dt.setMode(Q.TRIANGLES);else if(J.isLine){let Je=ne.linewidth;Je===void 0&&(Je=1),ot.setLineWidth(Je*Pt()),J.isLineSegments?dt.setMode(Q.LINES):J.isLineLoop?dt.setMode(Q.LINE_LOOP):dt.setMode(Q.LINE_STRIP)}else J.isPoints?dt.setMode(Q.POINTS):J.isSprite&&dt.setMode(Q.TRIANGLES);if(J.isBatchedMesh)if(J._multiDrawInstances!==null)Gl("WebGLRenderer: renderMultiDrawInstances has been deprecated and will be removed in r184. Append to renderMultiDraw arguments and use indirection."),dt.renderMultiDrawInstances(J._multiDrawStarts,J._multiDrawCounts,J._multiDrawCount,J._multiDrawInstances);else if(bt.get("WEBGL_multi_draw"))dt.renderMultiDraw(J._multiDrawStarts,J._multiDrawCounts,J._multiDrawCount);else{const Je=J._multiDrawStarts,ht=J._multiDrawCounts,lt=J._multiDrawCount,rn=Ye?ve.get(Ye).bytesPerElement:1,Qn=A.get(ne).currentProgram.getUniforms();for(let nn=0;nn<lt;nn++)Qn.setValue(Q,"_gl_DrawID",nn),dt.render(Je[nn]/rn,ht[nn])}else if(J.isInstancedMesh)dt.renderInstances(ft,en,J.count);else if($.isInstancedBufferGeometry){const Je=$._maxInstanceCount!==void 0?$._maxInstanceCount:1/0,ht=Math.min($.instanceCount,Je);dt.renderInstances(ft,en,ht)}else dt.render(ft,en)};function La(w,V,$){w.transparent===!0&&w.side===ei&&w.forceSinglePass===!1?(w.side=ti,w.needsUpdate=!0,se(w,V,$),w.side=Lr,w.needsUpdate=!0,se(w,V,$),w.side=ei):se(w,V,$)}this.compile=function(w,V,$=null){$===null&&($=w),L=Ce.get($),L.init(V),z.push(L),$.traverseVisible(function(J){J.isLight&&J.layers.test(V.layers)&&(L.pushLight(J),J.castShadow&&L.pushShadow(J))}),w!==$&&w.traverseVisible(function(J){J.isLight&&J.layers.test(V.layers)&&(L.pushLight(J),J.castShadow&&L.pushShadow(J))}),L.setupLights();const ne=new Set;return w.traverse(function(J){if(!(J.isMesh||J.isPoints||J.isLine||J.isSprite))return;const be=J.material;if(be)if(Array.isArray(be))for(let Ie=0;Ie<be.length;Ie++){const Be=be[Ie];La(Be,$,J),ne.add(Be)}else La(be,$,J),ne.add(be)}),L=z.pop(),ne},this.compileAsync=function(w,V,$=null){const ne=this.compile(w,V,$);return new Promise(J=>{function be(){if(ne.forEach(function(Ie){A.get(Ie).currentProgram.isReady()&&ne.delete(Ie)}),ne.size===0){J(w);return}setTimeout(be,10)}bt.get("KHR_parallel_shader_compile")!==null?be():setTimeout(be,10)})};let Pi=null;function Ii(w){Pi&&Pi(w)}function Ki(){vt.stop()}function Kn(){vt.start()}const vt=new Kg;vt.setAnimationLoop(Ii),typeof self<"u"&&vt.setContext(self),this.setAnimationLoop=function(w){Pi=w,ke.setAnimationLoop(w),w===null?vt.stop():vt.start()},ke.addEventListener("sessionstart",Ki),ke.addEventListener("sessionend",Kn),this.render=function(w,V){if(V!==void 0&&V.isCamera!==!0){_n("WebGLRenderer.render: camera is not an instance of THREE.Camera.");return}if(y===!0)return;const $=ke.enabled===!0&&ke.isPresenting===!0,ne=P!==null&&(j===null||$)&&P.begin(x,j);if(w.matrixWorldAutoUpdate===!0&&w.updateMatrixWorld(),V.parent===null&&V.matrixWorldAutoUpdate===!0&&V.updateMatrixWorld(),ke.enabled===!0&&ke.isPresenting===!0&&(P===null||P.isCompositing()===!1)&&(ke.cameraAutoUpdate===!0&&ke.updateCamera(V),V=ke.getCamera()),w.isScene===!0&&w.onBeforeRender(x,w,V,j),L=Ce.get(w,z.length),L.init(V),z.push(L),Wt.multiplyMatrices(V.projectionMatrix,V.matrixWorldInverse),St.setFromProjectionMatrix(Wt,Sf,V.reversedDepth),at=this.localClippingEnabled,Ze=tt.init(this.clippingPlanes,at),U=ye.get(w,N.length),U.init(),N.push(U),ke.enabled===!0&&ke.isPresenting===!0){const Ie=x.xr.getDepthSensingMesh();Ie!==null&&Qi(Ie,V,-1/0,x.sortObjects)}Qi(w,V,0,x.sortObjects),U.finish(),x.sortObjects===!0&&U.sort(we,gt),Tt=ke.enabled===!1||ke.isPresenting===!1||ke.hasDepthSensing()===!1,Tt&&Le.addToRenderList(U,w),this.info.render.frame++,Ze===!0&&tt.beginShadows();const J=L.state.shadowsArray;if(nt.render(J,w,V),Ze===!0&&tt.endShadows(),this.info.autoReset===!0&&this.info.reset(),(ne&&P.hasRenderPass())===!1){const Ie=U.opaque,Be=U.transmissive;if(L.setupLights(),V.isArrayCamera){const Ye=V.cameras;if(Be.length>0)for(let We=0,ut=Ye.length;We<ut;We++){const qe=Ye[We];b(Ie,Be,w,qe)}Tt&&Le.render(w);for(let We=0,ut=Ye.length;We<ut;We++){const qe=Ye[We];pn(U,w,qe,qe.viewport)}}else Be.length>0&&b(Ie,Be,w,V),Tt&&Le.render(w),pn(U,w,V)}j!==null&&Z===0&&(te.updateMultisampleRenderTarget(j),te.updateRenderTargetMipmap(j)),ne&&P.end(x),w.isScene===!0&&w.onAfterRender(x,w,V),Qe.resetDefaultState(),W=-1,k=null,z.pop(),z.length>0?(L=z[z.length-1],Ze===!0&&tt.setGlobalState(x.clippingPlanes,L.state.camera)):L=null,N.pop(),N.length>0?U=N[N.length-1]:U=null};function Qi(w,V,$,ne){if(w.visible===!1)return;if(w.layers.test(V.layers)){if(w.isGroup)$=w.renderOrder;else if(w.isLOD)w.autoUpdate===!0&&w.update(V);else if(w.isLight)L.pushLight(w),w.castShadow&&L.pushShadow(w);else if(w.isSprite){if(!w.frustumCulled||St.intersectsSprite(w)){ne&&Ct.setFromMatrixPosition(w.matrixWorld).applyMatrix4(Wt);const Ie=je.update(w),Be=w.material;Be.visible&&U.push(w,Ie,Be,$,Ct.z,null)}}else if((w.isMesh||w.isLine||w.isPoints)&&(!w.frustumCulled||St.intersectsObject(w))){const Ie=je.update(w),Be=w.material;if(ne&&(w.boundingSphere!==void 0?(w.boundingSphere===null&&w.computeBoundingSphere(),Ct.copy(w.boundingSphere.center)):(Ie.boundingSphere===null&&Ie.computeBoundingSphere(),Ct.copy(Ie.boundingSphere.center)),Ct.applyMatrix4(w.matrixWorld).applyMatrix4(Wt)),Array.isArray(Be)){const Ye=Ie.groups;for(let We=0,ut=Ye.length;We<ut;We++){const qe=Ye[We],ft=Be[qe.materialIndex];ft&&ft.visible&&U.push(w,Ie,ft,$,Ct.z,qe)}}else Be.visible&&U.push(w,Ie,Be,$,Ct.z,null)}}const be=w.children;for(let Ie=0,Be=be.length;Ie<Be;Ie++)Qi(be[Ie],V,$,ne)}function pn(w,V,$,ne){const{opaque:J,transmissive:be,transparent:Ie}=w;L.setupLightsView($),Ze===!0&&tt.setGlobalState(x.clippingPlanes,$),ne&&ot.viewport(G.copy(ne)),J.length>0&&I(J,V,$),be.length>0&&I(be,V,$),Ie.length>0&&I(Ie,V,$),ot.buffers.depth.setTest(!0),ot.buffers.depth.setMask(!0),ot.buffers.color.setMask(!0),ot.setPolygonOffset(!1)}function b(w,V,$,ne){if(($.isScene===!0?$.overrideMaterial:null)!==null)return;if(L.state.transmissionRenderTarget[ne.id]===void 0){const ft=bt.has("EXT_color_buffer_half_float")||bt.has("EXT_color_buffer_float");L.state.transmissionRenderTarget[ne.id]=new xn(1,1,{generateMipmaps:!0,type:ft?Un:Ln,minFilter:Cr,samples:Ft.samples,stencilBuffer:c,resolveDepthBuffer:!1,resolveStencilBuffer:!1,colorSpace:Rn.workingColorSpace})}const be=L.state.transmissionRenderTarget[ne.id],Ie=ne.viewport||G;be.setSize(Ie.z*x.transmissionResolutionScale,Ie.w*x.transmissionResolutionScale);const Be=x.getRenderTarget(),Ye=x.getActiveCubeFace(),We=x.getActiveMipmapLevel();x.setRenderTarget(be),x.getClearColor(fe),pe=x.getClearAlpha(),pe<1&&x.setClearColor(16777215,.5),x.clear(),Tt&&Le.render($);const ut=x.toneMapping;x.toneMapping=Li;const qe=ne.viewport;if(ne.viewport!==void 0&&(ne.viewport=void 0),L.setupLightsView(ne),Ze===!0&&tt.setGlobalState(x.clippingPlanes,ne),I(w,$,ne),te.updateMultisampleRenderTarget(be),te.updateRenderTargetMipmap(be),bt.has("WEBGL_multisampled_render_to_texture")===!1){let ft=!1;for(let Lt=0,en=V.length;Lt<en;Lt++){const Bt=V[Lt],{object:dt,geometry:Je,material:ht,group:lt}=Bt;if(ht.side===ei&&dt.layers.test(ne.layers)){const rn=ht.side;ht.side=ti,ht.needsUpdate=!0,K(dt,$,ne,Je,ht,lt),ht.side=rn,ht.needsUpdate=!0,ft=!0}}ft===!0&&(te.updateMultisampleRenderTarget(be),te.updateRenderTargetMipmap(be))}x.setRenderTarget(Be,Ye,We),x.setClearColor(fe,pe),qe!==void 0&&(ne.viewport=qe),x.toneMapping=ut}function I(w,V,$){const ne=V.isScene===!0?V.overrideMaterial:null;for(let J=0,be=w.length;J<be;J++){const Ie=w[J],{object:Be,geometry:Ye,group:We}=Ie;let ut=Ie.material;ut.allowOverride===!0&&ne!==null&&(ut=ne),Be.layers.test($.layers)&&K(Be,V,$,Ye,ut,We)}}function K(w,V,$,ne,J,be){w.onBeforeRender(x,V,$,ne,J,be),w.modelViewMatrix.multiplyMatrices($.matrixWorldInverse,w.matrixWorld),w.normalMatrix.getNormalMatrix(w.modelViewMatrix),J.onBeforeRender(x,V,$,ne,w,be),J.transparent===!0&&J.side===ei&&J.forceSinglePass===!1?(J.side=ti,J.needsUpdate=!0,x.renderBufferDirect($,V,ne,J,w,be),J.side=Lr,J.needsUpdate=!0,x.renderBufferDirect($,V,ne,J,w,be),J.side=ei):x.renderBufferDirect($,V,ne,J,w,be),w.onAfterRender(x,V,$,ne,J,be)}function se(w,V,$){V.isScene!==!0&&(V=Nt);const ne=A.get(w),J=L.state.lights,be=L.state.shadowsArray,Ie=J.state.version,Be=st.getParameters(w,J.state,be,V,$),Ye=st.getProgramCacheKey(Be);let We=ne.programs;ne.environment=w.isMeshStandardMaterial?V.environment:null,ne.fog=V.fog,ne.envMap=(w.isMeshStandardMaterial?Ee:ge).get(w.envMap||ne.environment),ne.envMapRotation=ne.environment!==null&&w.envMap===null?V.environmentRotation:w.envMapRotation,We===void 0&&(w.addEventListener("dispose",ci),We=new Map,ne.programs=We);let ut=We.get(Ye);if(ut!==void 0){if(ne.currentProgram===ut&&ne.lightsStateVersion===Ie)return he(w,Be),ut}else Be.uniforms=st.getUniforms(w),w.onBeforeCompile(Be,x),ut=st.acquireProgram(Be,Ye),We.set(Ye,ut),ne.uniforms=Be.uniforms;const qe=ne.uniforms;return(!w.isShaderMaterial&&!w.isRawShaderMaterial||w.clipping===!0)&&(qe.clippingPlanes=tt.uniform),he(w,Be),ne.needsLights=Pe(w),ne.lightsStateVersion=Ie,ne.needsLights&&(qe.ambientLightColor.value=J.state.ambient,qe.lightProbe.value=J.state.probe,qe.directionalLights.value=J.state.directional,qe.directionalLightShadows.value=J.state.directionalShadow,qe.spotLights.value=J.state.spot,qe.spotLightShadows.value=J.state.spotShadow,qe.rectAreaLights.value=J.state.rectArea,qe.ltc_1.value=J.state.rectAreaLTC1,qe.ltc_2.value=J.state.rectAreaLTC2,qe.pointLights.value=J.state.point,qe.pointLightShadows.value=J.state.pointShadow,qe.hemisphereLights.value=J.state.hemi,qe.directionalShadowMap.value=J.state.directionalShadowMap,qe.directionalShadowMatrix.value=J.state.directionalShadowMatrix,qe.spotShadowMap.value=J.state.spotShadowMap,qe.spotLightMatrix.value=J.state.spotLightMatrix,qe.spotLightMap.value=J.state.spotLightMap,qe.pointShadowMap.value=J.state.pointShadowMap,qe.pointShadowMatrix.value=J.state.pointShadowMatrix),ne.currentProgram=ut,ne.uniformsList=null,ut}function me(w){if(w.uniformsList===null){const V=w.currentProgram.getUniforms();w.uniformsList=Bl.seqWithValue(V.seq,w.uniforms)}return w.uniformsList}function he(w,V){const $=A.get(w);$.outputColorSpace=V.outputColorSpace,$.batching=V.batching,$.batchingColor=V.batchingColor,$.instancing=V.instancing,$.instancingColor=V.instancingColor,$.instancingMorph=V.instancingMorph,$.skinning=V.skinning,$.morphTargets=V.morphTargets,$.morphNormals=V.morphNormals,$.morphColors=V.morphColors,$.morphTargetsCount=V.morphTargetsCount,$.numClippingPlanes=V.numClippingPlanes,$.numIntersection=V.numClipIntersection,$.vertexAlphas=V.vertexAlphas,$.vertexTangents=V.vertexTangents,$.toneMapping=V.toneMapping}function Fe(w,V,$,ne,J){V.isScene!==!0&&(V=Nt),te.resetTextureUnits();const be=V.fog,Ie=ne.isMeshStandardMaterial?V.environment:null,Be=j===null?x.outputColorSpace:j.isXRRenderTarget===!0?j.texture.colorSpace:oa,Ye=(ne.isMeshStandardMaterial?Ee:ge).get(ne.envMap||Ie),We=ne.vertexColors===!0&&!!$.attributes.color&&$.attributes.color.itemSize===4,ut=!!$.attributes.tangent&&(!!ne.normalMap||ne.anisotropy>0),qe=!!$.morphAttributes.position,ft=!!$.morphAttributes.normal,Lt=!!$.morphAttributes.color;let en=Li;ne.toneMapped&&(j===null||j.isXRRenderTarget===!0)&&(en=x.toneMapping);const Bt=$.morphAttributes.position||$.morphAttributes.normal||$.morphAttributes.color,dt=Bt!==void 0?Bt.length:0,Je=A.get(ne),ht=L.state.lights;if(Ze===!0&&(at===!0||w!==k)){const Bn=w===k&&ne.id===W;tt.setState(ne,w,Bn)}let lt=!1;ne.version===Je.__version?(Je.needsLights&&Je.lightsStateVersion!==ht.state.version||Je.outputColorSpace!==Be||J.isBatchedMesh&&Je.batching===!1||!J.isBatchedMesh&&Je.batching===!0||J.isBatchedMesh&&Je.batchingColor===!0&&J.colorTexture===null||J.isBatchedMesh&&Je.batchingColor===!1&&J.colorTexture!==null||J.isInstancedMesh&&Je.instancing===!1||!J.isInstancedMesh&&Je.instancing===!0||J.isSkinnedMesh&&Je.skinning===!1||!J.isSkinnedMesh&&Je.skinning===!0||J.isInstancedMesh&&Je.instancingColor===!0&&J.instanceColor===null||J.isInstancedMesh&&Je.instancingColor===!1&&J.instanceColor!==null||J.isInstancedMesh&&Je.instancingMorph===!0&&J.morphTexture===null||J.isInstancedMesh&&Je.instancingMorph===!1&&J.morphTexture!==null||Je.envMap!==Ye||ne.fog===!0&&Je.fog!==be||Je.numClippingPlanes!==void 0&&(Je.numClippingPlanes!==tt.numPlanes||Je.numIntersection!==tt.numIntersection)||Je.vertexAlphas!==We||Je.vertexTangents!==ut||Je.morphTargets!==qe||Je.morphNormals!==ft||Je.morphColors!==Lt||Je.toneMapping!==en||Je.morphTargetsCount!==dt)&&(lt=!0):(lt=!0,Je.__version=ne.version);let rn=Je.currentProgram;lt===!0&&(rn=se(ne,V,J));let Qn=!1,nn=!1,ni=!1;const sn=rn.getUniforms(),In=Je.uniforms;if(ot.useProgram(rn.program)&&(Qn=!0,nn=!0,ni=!0),ne.id!==W&&(W=ne.id,nn=!0),Qn||k!==w){ot.buffers.depth.getReversed()&&w.reversedDepth!==!0&&(w._reversedDepth=!0,w.updateProjectionMatrix()),sn.setValue(Q,"projectionMatrix",w.projectionMatrix),sn.setValue(Q,"viewMatrix",w.matrixWorldInverse);const Gn=sn.map.cameraPosition;Gn!==void 0&&Gn.setValue(Q,_t.setFromMatrixPosition(w.matrixWorld)),Ft.logarithmicDepthBuffer&&sn.setValue(Q,"logDepthBufFC",2/(Math.log(w.far+1)/Math.LN2)),(ne.isMeshPhongMaterial||ne.isMeshToonMaterial||ne.isMeshLambertMaterial||ne.isMeshBasicMaterial||ne.isMeshStandardMaterial||ne.isShaderMaterial)&&sn.setValue(Q,"isOrthographic",w.isOrthographicCamera===!0),k!==w&&(k=w,nn=!0,ni=!0)}if(Je.needsLights&&(ht.state.directionalShadowMap.length>0&&sn.setValue(Q,"directionalShadowMap",ht.state.directionalShadowMap,te),ht.state.spotShadowMap.length>0&&sn.setValue(Q,"spotShadowMap",ht.state.spotShadowMap,te),ht.state.pointShadowMap.length>0&&sn.setValue(Q,"pointShadowMap",ht.state.pointShadowMap,te)),J.isSkinnedMesh){sn.setOptional(Q,J,"bindMatrix"),sn.setOptional(Q,J,"bindMatrixInverse");const Bn=J.skeleton;Bn&&(Bn.boneTexture===null&&Bn.computeBoneTexture(),sn.setValue(Q,"boneTexture",Bn.boneTexture,te))}J.isBatchedMesh&&(sn.setOptional(Q,J,"batchingTexture"),sn.setValue(Q,"batchingTexture",J._matricesTexture,te),sn.setOptional(Q,J,"batchingIdTexture"),sn.setValue(Q,"batchingIdTexture",J._indirectTexture,te),sn.setOptional(Q,J,"batchingColorTexture"),J._colorsTexture!==null&&sn.setValue(Q,"batchingColorTexture",J._colorsTexture,te));const ui=$.morphAttributes;if((ui.position!==void 0||ui.normal!==void 0||ui.color!==void 0)&&ct.update(J,$,rn),(nn||Je.receiveShadow!==J.receiveShadow)&&(Je.receiveShadow=J.receiveShadow,sn.setValue(Q,"receiveShadow",J.receiveShadow)),ne.isMeshGouraudMaterial&&ne.envMap!==null&&(In.envMap.value=Ye,In.flipEnvMap.value=Ye.isCubeTexture&&Ye.isRenderTargetTexture===!1?-1:1),ne.isMeshStandardMaterial&&ne.envMap===null&&V.environment!==null&&(In.envMapIntensity.value=V.environmentIntensity),In.dfgLUT!==void 0&&(In.dfgLUT.value=qR()),nn&&(sn.setValue(Q,"toneMappingExposure",x.toneMappingExposure),Je.needsLights&&Ue(In,ni),be&&ne.fog===!0&&mt.refreshFogUniforms(In,be),mt.refreshMaterialUniforms(In,ne,Ne,Me,L.state.transmissionRenderTarget[w.id]),Bl.upload(Q,me(Je),In,te)),ne.isShaderMaterial&&ne.uniformsNeedUpdate===!0&&(Bl.upload(Q,me(Je),In,te),ne.uniformsNeedUpdate=!1),ne.isSpriteMaterial&&sn.setValue(Q,"center",J.center),sn.setValue(Q,"modelViewMatrix",J.modelViewMatrix),sn.setValue(Q,"normalMatrix",J.normalMatrix),sn.setValue(Q,"modelMatrix",J.matrixWorld),ne.isShaderMaterial||ne.isRawShaderMaterial){const Bn=ne.uniformsGroups;for(let Gn=0,Xr=Bn.length;Gn<Xr;Gn++){const Ji=Bn[Gn];De.update(Ji,rn),De.bind(Ji,rn)}}return rn}function Ue(w,V){w.ambientLightColor.needsUpdate=V,w.lightProbe.needsUpdate=V,w.directionalLights.needsUpdate=V,w.directionalLightShadows.needsUpdate=V,w.pointLights.needsUpdate=V,w.pointLightShadows.needsUpdate=V,w.spotLights.needsUpdate=V,w.spotLightShadows.needsUpdate=V,w.rectAreaLights.needsUpdate=V,w.hemisphereLights.needsUpdate=V}function Pe(w){return w.isMeshLambertMaterial||w.isMeshToonMaterial||w.isMeshPhongMaterial||w.isMeshStandardMaterial||w.isShadowMaterial||w.isShaderMaterial&&w.lights===!0}this.getActiveCubeFace=function(){return B},this.getActiveMipmapLevel=function(){return Z},this.getRenderTarget=function(){return j},this.setRenderTargetTextures=function(w,V,$){const ne=A.get(w);ne.__autoAllocateDepthBuffer=w.resolveDepthBuffer===!1,ne.__autoAllocateDepthBuffer===!1&&(ne.__useRenderToTexture=!1),A.get(w.texture).__webglTexture=V,A.get(w.depthTexture).__webglTexture=ne.__autoAllocateDepthBuffer?void 0:$,ne.__hasExternalTextures=!0},this.setRenderTargetFramebuffer=function(w,V){const $=A.get(w);$.__webglFramebuffer=V,$.__useDefaultFramebuffer=V===void 0};const Ae=Q.createFramebuffer();this.setRenderTarget=function(w,V=0,$=0){j=w,B=V,Z=$;let ne=null,J=!1,be=!1;if(w){const Be=A.get(w);if(Be.__useDefaultFramebuffer!==void 0){ot.bindFramebuffer(Q.FRAMEBUFFER,Be.__webglFramebuffer),G.copy(w.viewport),q.copy(w.scissor),re=w.scissorTest,ot.viewport(G),ot.scissor(q),ot.setScissorTest(re),W=-1;return}else if(Be.__webglFramebuffer===void 0)te.setupRenderTarget(w);else if(Be.__hasExternalTextures)te.rebindTextures(w,A.get(w.texture).__webglTexture,A.get(w.depthTexture).__webglTexture);else if(w.depthBuffer){const ut=w.depthTexture;if(Be.__boundDepthTexture!==ut){if(ut!==null&&A.has(ut)&&(w.width!==ut.image.width||w.height!==ut.image.height))throw new Error("WebGLRenderTarget: Attached DepthTexture is initialized to the incorrect size.");te.setupDepthRenderbuffer(w)}}const Ye=w.texture;(Ye.isData3DTexture||Ye.isDataArrayTexture||Ye.isCompressedArrayTexture)&&(be=!0);const We=A.get(w).__webglFramebuffer;w.isWebGLCubeRenderTarget?(Array.isArray(We[V])?ne=We[V][$]:ne=We[V],J=!0):w.samples>0&&te.useMultisampledRTT(w)===!1?ne=A.get(w).__webglMultisampledFramebuffer:Array.isArray(We)?ne=We[$]:ne=We,G.copy(w.viewport),q.copy(w.scissor),re=w.scissorTest}else G.copy(ce).multiplyScalar(Ne).floor(),q.copy(xe).multiplyScalar(Ne).floor(),re=Ge;if($!==0&&(ne=Ae),ot.bindFramebuffer(Q.FRAMEBUFFER,ne)&&ot.drawBuffers(w,ne),ot.viewport(G),ot.scissor(q),ot.setScissorTest(re),J){const Be=A.get(w.texture);Q.framebufferTexture2D(Q.FRAMEBUFFER,Q.COLOR_ATTACHMENT0,Q.TEXTURE_CUBE_MAP_POSITIVE_X+V,Be.__webglTexture,$)}else if(be){const Be=V;for(let Ye=0;Ye<w.textures.length;Ye++){const We=A.get(w.textures[Ye]);Q.framebufferTextureLayer(Q.FRAMEBUFFER,Q.COLOR_ATTACHMENT0+Ye,We.__webglTexture,$,Be)}}else if(w!==null&&$!==0){const Be=A.get(w.texture);Q.framebufferTexture2D(Q.FRAMEBUFFER,Q.COLOR_ATTACHMENT0,Q.TEXTURE_2D,Be.__webglTexture,$)}W=-1},this.readRenderTargetPixels=function(w,V,$,ne,J,be,Ie,Be=0){if(!(w&&w.isWebGLRenderTarget)){_n("WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");return}let Ye=A.get(w).__webglFramebuffer;if(w.isWebGLCubeRenderTarget&&Ie!==void 0&&(Ye=Ye[Ie]),Ye){ot.bindFramebuffer(Q.FRAMEBUFFER,Ye);try{const We=w.textures[Be],ut=We.format,qe=We.type;if(!Ft.textureFormatReadable(ut)){_n("WebGLRenderer.readRenderTargetPixels: renderTarget is not in RGBA or implementation defined format.");return}if(!Ft.textureTypeReadable(qe)){_n("WebGLRenderer.readRenderTargetPixels: renderTarget is not in UnsignedByteType or implementation defined type.");return}V>=0&&V<=w.width-ne&&$>=0&&$<=w.height-J&&(w.textures.length>1&&Q.readBuffer(Q.COLOR_ATTACHMENT0+Be),Q.readPixels(V,$,ne,J,Oe.convert(ut),Oe.convert(qe),be))}finally{const We=j!==null?A.get(j).__webglFramebuffer:null;ot.bindFramebuffer(Q.FRAMEBUFFER,We)}}},this.readRenderTargetPixelsAsync=async function(w,V,$,ne,J,be,Ie,Be=0){if(!(w&&w.isWebGLRenderTarget))throw new Error("THREE.WebGLRenderer.readRenderTargetPixels: renderTarget is not THREE.WebGLRenderTarget.");let Ye=A.get(w).__webglFramebuffer;if(w.isWebGLCubeRenderTarget&&Ie!==void 0&&(Ye=Ye[Ie]),Ye)if(V>=0&&V<=w.width-ne&&$>=0&&$<=w.height-J){ot.bindFramebuffer(Q.FRAMEBUFFER,Ye);const We=w.textures[Be],ut=We.format,qe=We.type;if(!Ft.textureFormatReadable(ut))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in RGBA or implementation defined format.");if(!Ft.textureTypeReadable(qe))throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: renderTarget is not in UnsignedByteType or implementation defined type.");const ft=Q.createBuffer();Q.bindBuffer(Q.PIXEL_PACK_BUFFER,ft),Q.bufferData(Q.PIXEL_PACK_BUFFER,be.byteLength,Q.STREAM_READ),w.textures.length>1&&Q.readBuffer(Q.COLOR_ATTACHMENT0+Be),Q.readPixels(V,$,ne,J,Oe.convert(ut),Oe.convert(qe),0);const Lt=j!==null?A.get(j).__webglFramebuffer:null;ot.bindFramebuffer(Q.FRAMEBUFFER,Lt);const en=Q.fenceSync(Q.SYNC_GPU_COMMANDS_COMPLETE,0);return Q.flush(),await nS(Q,en,4),Q.bindBuffer(Q.PIXEL_PACK_BUFFER,ft),Q.getBufferSubData(Q.PIXEL_PACK_BUFFER,0,be),Q.deleteBuffer(ft),Q.deleteSync(en),be}else throw new Error("THREE.WebGLRenderer.readRenderTargetPixelsAsync: requested read bounds are out of range.")},this.copyFramebufferToTexture=function(w,V=null,$=0){const ne=Math.pow(2,-$),J=Math.floor(w.image.width*ne),be=Math.floor(w.image.height*ne),Ie=V!==null?V.x:0,Be=V!==null?V.y:0;te.setTexture2D(w,0),Q.copyTexSubImage2D(Q.TEXTURE_2D,$,0,0,Ie,Be,J,be),ot.unbindTexture()};const Xe=Q.createFramebuffer(),ze=Q.createFramebuffer();this.copyTextureToTexture=function(w,V,$=null,ne=null,J=0,be=null){be===null&&(J!==0?(Gl("WebGLRenderer: copyTextureToTexture function signature has changed to support src and dst mipmap levels."),be=J,J=0):be=0);let Ie,Be,Ye,We,ut,qe,ft,Lt,en;const Bt=w.isCompressedTexture?w.mipmaps[be]:w.image;if($!==null)Ie=$.max.x-$.min.x,Be=$.max.y-$.min.y,Ye=$.isBox3?$.max.z-$.min.z:1,We=$.min.x,ut=$.min.y,qe=$.isBox3?$.min.z:0;else{const ui=Math.pow(2,-J);Ie=Math.floor(Bt.width*ui),Be=Math.floor(Bt.height*ui),w.isDataArrayTexture?Ye=Bt.depth:w.isData3DTexture?Ye=Math.floor(Bt.depth*ui):Ye=1,We=0,ut=0,qe=0}ne!==null?(ft=ne.x,Lt=ne.y,en=ne.z):(ft=0,Lt=0,en=0);const dt=Oe.convert(V.format),Je=Oe.convert(V.type);let ht;V.isData3DTexture?(te.setTexture3D(V,0),ht=Q.TEXTURE_3D):V.isDataArrayTexture||V.isCompressedArrayTexture?(te.setTexture2DArray(V,0),ht=Q.TEXTURE_2D_ARRAY):(te.setTexture2D(V,0),ht=Q.TEXTURE_2D),Q.pixelStorei(Q.UNPACK_FLIP_Y_WEBGL,V.flipY),Q.pixelStorei(Q.UNPACK_PREMULTIPLY_ALPHA_WEBGL,V.premultiplyAlpha),Q.pixelStorei(Q.UNPACK_ALIGNMENT,V.unpackAlignment);const lt=Q.getParameter(Q.UNPACK_ROW_LENGTH),rn=Q.getParameter(Q.UNPACK_IMAGE_HEIGHT),Qn=Q.getParameter(Q.UNPACK_SKIP_PIXELS),nn=Q.getParameter(Q.UNPACK_SKIP_ROWS),ni=Q.getParameter(Q.UNPACK_SKIP_IMAGES);Q.pixelStorei(Q.UNPACK_ROW_LENGTH,Bt.width),Q.pixelStorei(Q.UNPACK_IMAGE_HEIGHT,Bt.height),Q.pixelStorei(Q.UNPACK_SKIP_PIXELS,We),Q.pixelStorei(Q.UNPACK_SKIP_ROWS,ut),Q.pixelStorei(Q.UNPACK_SKIP_IMAGES,qe);const sn=w.isDataArrayTexture||w.isData3DTexture,In=V.isDataArrayTexture||V.isData3DTexture;if(w.isDepthTexture){const ui=A.get(w),Bn=A.get(V),Gn=A.get(ui.__renderTarget),Xr=A.get(Bn.__renderTarget);ot.bindFramebuffer(Q.READ_FRAMEBUFFER,Gn.__webglFramebuffer),ot.bindFramebuffer(Q.DRAW_FRAMEBUFFER,Xr.__webglFramebuffer);for(let Ji=0;Ji<Ye;Ji++)sn&&(Q.framebufferTextureLayer(Q.READ_FRAMEBUFFER,Q.COLOR_ATTACHMENT0,A.get(w).__webglTexture,J,qe+Ji),Q.framebufferTextureLayer(Q.DRAW_FRAMEBUFFER,Q.COLOR_ATTACHMENT0,A.get(V).__webglTexture,be,en+Ji)),Q.blitFramebuffer(We,ut,Ie,Be,ft,Lt,Ie,Be,Q.DEPTH_BUFFER_BIT,Q.NEAREST);ot.bindFramebuffer(Q.READ_FRAMEBUFFER,null),ot.bindFramebuffer(Q.DRAW_FRAMEBUFFER,null)}else if(J!==0||w.isRenderTargetTexture||A.has(w)){const ui=A.get(w),Bn=A.get(V);ot.bindFramebuffer(Q.READ_FRAMEBUFFER,Xe),ot.bindFramebuffer(Q.DRAW_FRAMEBUFFER,ze);for(let Gn=0;Gn<Ye;Gn++)sn?Q.framebufferTextureLayer(Q.READ_FRAMEBUFFER,Q.COLOR_ATTACHMENT0,ui.__webglTexture,J,qe+Gn):Q.framebufferTexture2D(Q.READ_FRAMEBUFFER,Q.COLOR_ATTACHMENT0,Q.TEXTURE_2D,ui.__webglTexture,J),In?Q.framebufferTextureLayer(Q.DRAW_FRAMEBUFFER,Q.COLOR_ATTACHMENT0,Bn.__webglTexture,be,en+Gn):Q.framebufferTexture2D(Q.DRAW_FRAMEBUFFER,Q.COLOR_ATTACHMENT0,Q.TEXTURE_2D,Bn.__webglTexture,be),J!==0?Q.blitFramebuffer(We,ut,Ie,Be,ft,Lt,Ie,Be,Q.COLOR_BUFFER_BIT,Q.NEAREST):In?Q.copyTexSubImage3D(ht,be,ft,Lt,en+Gn,We,ut,Ie,Be):Q.copyTexSubImage2D(ht,be,ft,Lt,We,ut,Ie,Be);ot.bindFramebuffer(Q.READ_FRAMEBUFFER,null),ot.bindFramebuffer(Q.DRAW_FRAMEBUFFER,null)}else In?w.isDataTexture||w.isData3DTexture?Q.texSubImage3D(ht,be,ft,Lt,en,Ie,Be,Ye,dt,Je,Bt.data):V.isCompressedArrayTexture?Q.compressedTexSubImage3D(ht,be,ft,Lt,en,Ie,Be,Ye,dt,Bt.data):Q.texSubImage3D(ht,be,ft,Lt,en,Ie,Be,Ye,dt,Je,Bt):w.isDataTexture?Q.texSubImage2D(Q.TEXTURE_2D,be,ft,Lt,Ie,Be,dt,Je,Bt.data):w.isCompressedTexture?Q.compressedTexSubImage2D(Q.TEXTURE_2D,be,ft,Lt,Bt.width,Bt.height,dt,Bt.data):Q.texSubImage2D(Q.TEXTURE_2D,be,ft,Lt,Ie,Be,dt,Je,Bt);Q.pixelStorei(Q.UNPACK_ROW_LENGTH,lt),Q.pixelStorei(Q.UNPACK_IMAGE_HEIGHT,rn),Q.pixelStorei(Q.UNPACK_SKIP_PIXELS,Qn),Q.pixelStorei(Q.UNPACK_SKIP_ROWS,nn),Q.pixelStorei(Q.UNPACK_SKIP_IMAGES,ni),be===0&&V.generateMipmaps&&Q.generateMipmap(ht),ot.unbindTexture()},this.initRenderTarget=function(w){A.get(w).__webglFramebuffer===void 0&&te.setupRenderTarget(w)},this.initTexture=function(w){w.isCubeTexture?te.setTextureCube(w,0):w.isData3DTexture?te.setTexture3D(w,0):w.isDataArrayTexture||w.isCompressedArrayTexture?te.setTexture2DArray(w,0):te.setTexture2D(w,0),ot.unbindTexture()},this.resetState=function(){B=0,Z=0,j=null,ot.reset(),Qe.reset()},typeof __THREE_DEVTOOLS__<"u"&&__THREE_DEVTOOLS__.dispatchEvent(new CustomEvent("observe",{detail:this}))}get coordinateSystem(){return Sf}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(a){this._outputColorSpace=a;const i=this.getContext();i.drawingBufferColorSpace=Rn._getDrawingBufferColorSpace(a),i.unpackColorSpace=Rn._getUnpackColorSpace()}}const ZR=Object.freeze(Object.defineProperty({__proto__:null,ACESFilmicToneMapping:cc,AddEquation:Ts,AddOperation:Lg,AdditiveAnimationBlendMode:sS,AdditiveBlending:Zi,AgXToneMapping:Pd,AlphaFormat:xg,AlwaysCompare:hg,AlwaysDepth:yo,AlwaysStencilFunc:oS,AmbientLight:lS,AnimationAction:cS,AnimationClip:uS,AnimationLoader:fS,AnimationMixer:dS,AnimationObjectGroup:hS,AnimationUtils:pS,ArcCurve:mS,ArrayCamera:Xv,ArrowHelper:vS,AttachedBindMode:gS,Audio:_S,AudioAnalyser:ES,AudioContext:SS,AudioListener:xS,AudioLoader:TS,AxesHelper:MS,BackSide:ti,BasicDepthPacking:Gr,BasicShadowMap:Fg,BatchedMesh:yS,Bone:bS,BooleanKeyframeTrack:AS,Box2:RS,Box3:Gd,Box3Helper:CS,BoxGeometry:oc,BoxHelper:US,BufferAttribute:wa,BufferGeometry:zr,BufferGeometryLoader:DS,ByteType:Cd,Cache:wS,Camera:NS,CameraHelper:LS,CanvasTexture:OS,CapsuleGeometry:PS,CatmullRomCurve3:Vd,CineonToneMapping:Id,CircleGeometry:IS,ClampToEdgeWrapping:Yi,Clock:Hg,Color:xt,ColorKeyframeTrack:BS,ColorManagement:Rn,CompressedArrayTexture:FS,CompressedCubeTexture:HS,CompressedTexture:zS,CompressedTextureLoader:GS,ConeGeometry:VS,ConstantAlphaFactor:Yv,ConstantColorFactor:Zv,Controls:XS,CubeCamera:WS,CubeDepthTexture:_g,CubeReflectionMapping:Br,CubeRefractionMapping:Fr,CubeTexture:wg,CubeTextureLoader:zg,CubeUVReflectionMapping:Oo,CubicBezierCurve:kS,CubicBezierCurve3:jS,CubicInterpolant:YS,CullFaceBack:ed,CullFaceFront:yg,CullFaceFrontBack:qS,CullFaceNone:Mg,Curve:ZS,CurvePath:KS,CustomBlending:bg,CustomToneMapping:Ld,CylinderGeometry:QS,Cylindrical:JS,Data3DTexture:Ng,DataArrayTexture:wd,DataTexture:xd,DataTextureLoader:Xd,DataUtils:Dr,DecrementStencilOp:$S,DecrementWrapStencilOp:ex,DefaultLoadingManager:tx,DepthFormat:Or,DepthStencilFormat:er,DepthTexture:Ir,DetachedBindMode:nx,DirectionalLight:ix,DirectionalLightHelper:ax,DiscreteInterpolant:rx,DodecahedronGeometry:sx,DoubleSide:ei,DstAlphaFactor:eg,DstColorFactor:tg,DynamicCopyUsage:ox,DynamicDrawUsage:lx,DynamicReadUsage:cx,EdgesGeometry:ux,EllipseCurve:fx,EqualCompare:fg,EqualDepth:jl,EqualStencilFunc:dx,EquirectangularReflectionMapping:bo,EquirectangularRefractionMapping:Zl,Euler:lc,EventDispatcher:Lo,ExternalTexture:Rd,ExtrudeGeometry:Wd,FileLoader:_o,Float16BufferAttribute:hx,Float32BufferAttribute:xf,FloatType:zn,Fog:px,FogExp2:mx,FramebufferTexture:vx,FrontSide:Lr,Frustum:Sd,FrustumArray:gx,GLBufferAttribute:_x,GLSL1:Ex,GLSL3:id,GreaterCompare:ug,GreaterDepth:Wl,GreaterEqualCompare:ic,GreaterEqualDepth:kl,GreaterEqualStencilFunc:Sx,GreaterStencilFunc:xx,GridHelper:Tx,Group:Mx,HalfFloatType:Un,HemisphereLight:yx,HemisphereLightHelper:bx,IcosahedronGeometry:Gg,ImageBitmapLoader:Ax,ImageLoader:Rx,ImageUtils:Cx,IncrementStencilOp:Ux,IncrementWrapStencilOp:Dx,InstancedBufferAttribute:wx,InstancedBufferGeometry:Nx,InstancedInterleavedBuffer:Lx,InstancedMesh:Ox,Int16BufferAttribute:Px,Int32BufferAttribute:Ix,Int8BufferAttribute:Bx,IntType:sc,InterleavedBuffer:Fx,InterleavedBufferAttribute:Hx,Interpolant:zx,InterpolateDiscrete:Gx,InterpolateLinear:Vx,InterpolateSmooth:Xx,InterpolationSamplingMode:Wx,InterpolationSamplingType:kx,InvertStencilOp:jx,KeepStencilOp:Yx,KeyframeTrack:qx,LOD:Zx,LatheGeometry:Kx,Layers:Kl,LessCompare:dg,LessDepth:Yl,LessEqualCompare:ac,LessEqualDepth:To,LessEqualStencilFunc:Qx,LessStencilFunc:Jx,Light:$x,LightProbe:eT,Line:tT,Line3:nT,LineBasicMaterial:iT,LineCurve:aT,LineCurve3:rT,LineDashedMaterial:sT,LineLoop:oT,LineSegments:lT,LinearFilter:cn,LinearInterpolant:cT,LinearMipMapLinearFilter:ad,LinearMipMapNearestFilter:uT,LinearMipmapLinearFilter:Cr,LinearMipmapNearestFilter:wl,LinearSRGBColorSpace:oa,LinearToneMapping:Fd,LinearTransfer:Hd,Loader:Vg,LoaderUtils:fT,LoadingManager:Xg,LoopOnce:dT,LoopPingPong:hT,LoopRepeat:pT,MOUSE:mT,Material:kd,MaterialLoader:vT,MathUtils:ln,Matrix2:gT,Matrix3:Yt,Matrix4:ir,MaxEquation:Bg,Mesh:Oi,MeshBasicMaterial:zd,MeshDepthMaterial:vg,MeshDistanceMaterial:gg,MeshLambertMaterial:_T,MeshMatcapMaterial:ET,MeshNormalMaterial:Wg,MeshPhongMaterial:ST,MeshPhysicalMaterial:xT,MeshStandardMaterial:TT,MeshToonMaterial:MT,MinEquation:Ig,MirroredRepeatWrapping:og,MixOperation:Og,MultiplyBlending:td,MultiplyOperation:Pg,NearestFilter:xi,NearestMipMapLinearFilter:yT,NearestMipMapNearestFilter:bT,NearestMipmapLinearFilter:po,NearestMipmapNearestFilter:lg,NeutralToneMapping:Od,NeverCompare:pg,NeverDepth:ql,NeverStencilFunc:AT,NoBlending:Zn,NoColorSpace:Da,NoNormalPacking:RT,NoToneMapping:Li,NormalAnimationBlendMode:CT,NormalBlending:go,NormalGAPacking:UT,NormalRGPacking:DT,NotEqualCompare:cg,NotEqualDepth:Xl,NotEqualStencilFunc:wT,NumberKeyframeTrack:NT,Object3D:kg,ObjectLoader:LT,ObjectSpaceNormalMap:Rg,OctahedronGeometry:OT,OneFactor:rg,OneMinusConstantAlphaFactor:jv,OneMinusConstantColorFactor:qv,OneMinusDstAlphaFactor:Kv,OneMinusDstColorFactor:Qv,OneMinusSrcAlphaFactor:Jv,OneMinusSrcColorFactor:$v,OrthographicCamera:ar,PCFShadowMap:Ms,PCFSoftShadowMap:vo,PMREMGenerator:rd,Path:PT,PerspectiveCamera:va,Plane:mg,PlaneGeometry:Ds,PlaneHelper:IT,PointLight:BT,PointLightHelper:FT,Points:HT,PointsMaterial:zT,PolarGridHelper:GT,PolyhedronGeometry:VT,PositionalAudio:XT,PropertyBinding:WT,PropertyMixer:kT,QuadraticBezierCurve:jT,QuadraticBezierCurve3:jg,Quaternion:Yg,QuaternionKeyframeTrack:YT,QuaternionLinearInterpolant:qT,R11_EAC_Format:Uf,RED_GREEN_RGTC2_Format:Jf,RED_RGTC1_Format:Kf,REVISION:Us,RG11_EAC_Format:wf,RGBADepthPacking:ZT,RGBAFormat:oi,RGBAIntegerFormat:Td,RGBA_ASTC_10x10_Format:Wf,RGBA_ASTC_10x5_Format:Gf,RGBA_ASTC_10x6_Format:Vf,RGBA_ASTC_10x8_Format:Xf,RGBA_ASTC_12x10_Format:kf,RGBA_ASTC_12x12_Format:jf,RGBA_ASTC_4x4_Format:Lf,RGBA_ASTC_5x4_Format:Of,RGBA_ASTC_5x5_Format:Pf,RGBA_ASTC_6x5_Format:If,RGBA_ASTC_6x6_Format:Bf,RGBA_ASTC_8x5_Format:Ff,RGBA_ASTC_8x6_Format:Hf,RGBA_ASTC_8x8_Format:zf,RGBA_BPTC_Format:Yf,RGBA_ETC2_EAC_Format:Cf,RGBA_PVRTC_2BPPV1_Format:bf,RGBA_PVRTC_4BPPV1_Format:yf,RGBA_S3TC_DXT1_Format:Ll,RGBA_S3TC_DXT3_Format:Ol,RGBA_S3TC_DXT5_Format:Pl,RGBDepthPacking:KT,RGBFormat:Tg,RGBIntegerFormat:QT,RGB_BPTC_SIGNED_Format:qf,RGB_BPTC_UNSIGNED_Format:Zf,RGB_ETC1_Format:Af,RGB_ETC2_Format:Rf,RGB_PVRTC_2BPPV1_Format:Mf,RGB_PVRTC_4BPPV1_Format:Tf,RGB_S3TC_DXT1_Format:Nl,RGDepthPacking:JT,RGFormat:bs,RGIntegerFormat:Md,RawShaderMaterial:Vv,Ray:$T,Raycaster:uc,RectAreaLight:eM,RedFormat:Dd,RedIntegerFormat:yd,ReinhardToneMapping:Bd,RenderTarget:tM,RenderTarget3D:nM,RepeatWrapping:Vl,ReplaceStencilOp:iM,ReverseSubtractEquation:Wv,RingGeometry:aM,SIGNED_R11_EAC_Format:Df,SIGNED_RED_GREEN_RGTC2_Format:$f,SIGNED_RED_RGTC1_Format:Qf,SIGNED_RG11_EAC_Format:Nf,SRGBColorSpace:Cn,SRGBTransfer:hn,Scene:As,ShaderChunk:wt,ShaderLib:sa,ShaderMaterial:On,ShadowMaterial:rM,Shape:jd,ShapeGeometry:sM,ShapePath:oM,ShapeUtils:lM,ShortType:Ud,Skeleton:cM,SkeletonHelper:uM,SkinnedMesh:fM,Source:dM,Sphere:qg,SphereGeometry:hM,Spherical:Zg,SphericalHarmonics3:pM,SplineCurve:mM,SpotLight:vM,SpotLightHelper:gM,Sprite:_M,SpriteMaterial:EM,SrcAlphaFactor:ig,SrcAlphaSaturateFactor:ng,SrcColorFactor:ag,StaticCopyUsage:SM,StaticDrawUsage:xM,StaticReadUsage:TM,StereoCamera:MM,StreamCopyUsage:yM,StreamDrawUsage:bM,StreamReadUsage:AM,StringKeyframeTrack:RM,SubtractEquation:kv,SubtractiveBlending:nd,TOUCH:CM,TangentSpaceNormalMap:Ag,TetrahedronGeometry:UM,Texture:qi,TextureLoader:fc,TextureUtils:DM,Timer:wM,TimestampQuery:NM,TorusGeometry:LM,TorusKnotGeometry:OM,Triangle:PM,TriangleFanDrawMode:IM,TriangleStripDrawMode:BM,TrianglesDrawMode:FM,TubeGeometry:Il,UVMapping:Ao,Uint16BufferAttribute:Dg,Uint32BufferAttribute:Ug,Uint8BufferAttribute:HM,Uint8ClampedBufferAttribute:zM,Uniform:At,UniformsGroup:GM,UniformsLib:Ke,UniformsUtils:Nd,UnsignedByteType:Ln,UnsignedInt101111Type:Sg,UnsignedInt248Type:Pr,UnsignedInt5999Type:Eg,UnsignedIntType:ga,UnsignedShort4444Type:bd,UnsignedShort5551Type:Ad,UnsignedShortType:Mo,VSMShadowMap:Ur,Vector2:Xt,Vector3:et,Vector4:qn,VectorKeyframeTrack:VM,VideoFrameTexture:XM,VideoTexture:WM,WebGL3DRenderTarget:kM,WebGLArrayRenderTarget:jM,WebGLCoordinateSystem:Sf,WebGLCubeRenderTarget:rc,WebGLRenderTarget:xn,WebGLRenderer:Yd,WebGLUtils:t_,WebGPUCoordinateSystem:YM,WebXRController:Dl,WireframeGeometry:qM,WrapAroundEnding:ZM,ZeroCurvatureEnding:KM,ZeroFactor:sg,ZeroSlopeEnding:QM,ZeroStencilOp:JM,createCanvasElement:Gv,error:_n,getConsoleFunction:$M,log:Ef,setConsoleFunction:ey,warn:dn,warnOnce:Gl},Symbol.toStringTag,{value:"Module"}));var Xu={exports:{}},Ua={};/**
 * @license React
 * react-reconciler-constants.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */var Vm;function KR(){return Vm||(Vm=1,Ua.ConcurrentRoot=1,Ua.ContinuousEventPriority=8,Ua.DefaultEventPriority=32,Ua.DiscreteEventPriority=2,Ua.IdleEventPriority=268435456,Ua.LegacyRoot=0,Ua.NoEventPriority=0),Ua}var Xm;function QR(){return Xm||(Xm=1,Xu.exports=KR()),Xu.exports}var Fl=QR(),Wu={exports:{}},ku={},ju={exports:{}},Yu={};/**
 * @license React
 * use-sync-external-store-shim.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */var Wm;function JR(){if(Wm)return Yu;Wm=1;var e=Ed();function a(m,E){return m===E&&(m!==0||1/m===1/E)||m!==m&&E!==E}var i=typeof Object.is=="function"?Object.is:a,s=e.useState,o=e.useEffect,c=e.useLayoutEffect,u=e.useDebugValue;function d(m,E){var M=E(),R=s({inst:{value:M,getSnapshot:E}}),C=R[0].inst,S=R[1];return c(function(){C.value=M,C.getSnapshot=E,h(C)&&S({inst:C})},[m,M,E]),o(function(){return h(C)&&S({inst:C}),m(function(){h(C)&&S({inst:C})})},[m]),u(M),M}function h(m){var E=m.getSnapshot;m=m.value;try{var M=E();return!i(m,M)}catch{return!0}}function g(m,E){return E()}var _=typeof window>"u"||typeof window.document>"u"||typeof window.document.createElement>"u"?g:d;return Yu.useSyncExternalStore=e.useSyncExternalStore!==void 0?e.useSyncExternalStore:_,Yu}var km;function $R(){return km||(km=1,ju.exports=JR()),ju.exports}/**
 * @license React
 * use-sync-external-store-shim/with-selector.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */var jm;function eC(){if(jm)return ku;jm=1;var e=Ed(),a=$R();function i(g,_){return g===_&&(g!==0||1/g===1/_)||g!==g&&_!==_}var s=typeof Object.is=="function"?Object.is:i,o=a.useSyncExternalStore,c=e.useRef,u=e.useEffect,d=e.useMemo,h=e.useDebugValue;return ku.useSyncExternalStoreWithSelector=function(g,_,m,E,M){var R=c(null);if(R.current===null){var C={hasValue:!1,value:null};R.current=C}else C=R.current;R=d(function(){function v(N){if(!T){if(T=!0,D=N,N=E(N),M!==void 0&&C.hasValue){var z=C.value;if(M(z,N))return U=z}return U=N}if(z=U,s(D,N))return z;var P=E(N);return M!==void 0&&M(z,P)?(D=N,z):(D=N,U=P)}var T=!1,D,U,L=m===void 0?null:m;return[function(){return v(_())},L===null?void 0:function(){return v(L())}]},[_,m,E,M]);var S=o(g,R[0],R[1]);return u(function(){C.hasValue=!0,C.value=S},[S]),h(S),S},ku}var Ym;function tC(){return Ym||(Ym=1,Wu.exports=eC()),Wu.exports}var nC=tC();const iC=Fv(nC),{useSyncExternalStoreWithSelector:aC}=iC,rC=e=>e;function sC(e,a=rC,i){const s=aC(e.subscribe,e.getState,e.getInitialState,a,i);return nc.useDebugValue(s),s}const qm=(e,a)=>{const i=$E(e),s=(o,c=a)=>sC(i,o,c);return Object.assign(s,i),s},n_=((e,a)=>e?qm(e,a):qm),oC=e=>typeof e=="object"&&typeof e.then=="function",wr=[];function i_(e,a,i=(s,o)=>s===o){if(e===a)return!0;if(!e||!a)return!1;const s=e.length;if(a.length!==s)return!1;for(let o=0;o<s;o++)if(!i(e[o],a[o]))return!1;return!0}function a_(e,a=null,i=!1,s={}){a===null&&(a=[e]);for(const c of wr)if(i_(a,c.keys,c.equal)){if(i)return;if(Object.prototype.hasOwnProperty.call(c,"error"))throw c.error;if(Object.prototype.hasOwnProperty.call(c,"response"))return s.lifespan&&s.lifespan>0&&(c.timeout&&clearTimeout(c.timeout),c.timeout=setTimeout(c.remove,s.lifespan)),c.response;if(!i)throw c.promise}const o={keys:a,equal:s.equal,remove:()=>{const c=wr.indexOf(o);c!==-1&&wr.splice(c,1)},promise:(oC(e)?e:e(...a)).then(c=>{o.response=c,s.lifespan&&s.lifespan>0&&(o.timeout=setTimeout(o.remove,s.lifespan))}).catch(c=>o.error=c)};if(wr.push(o),!i)throw o.promise}const lC=(e,a,i)=>a_(e,a,!1,i),cC=(e,a,i)=>void a_(e,a,!0,i),uC=e=>{if(e===void 0||e.length===0)wr.splice(0,wr.length);else{const a=wr.find(i=>i_(e,i.keys,i.equal));a&&a.remove()}};var qu={exports:{}},Zu={exports:{}},Ku={exports:{}},Qu={};/**
 * @license React
 * scheduler.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */var Zm;function fC(){return Zm||(Zm=1,(function(e){function a(G,q){var re=G.length;G.push(q);e:for(;0<re;){var fe=re-1>>>1,pe=G[fe];if(0<o(pe,q))G[fe]=q,G[re]=pe,re=fe;else break e}}function i(G){return G.length===0?null:G[0]}function s(G){if(G.length===0)return null;var q=G[0],re=G.pop();if(re!==q){G[0]=re;e:for(var fe=0,pe=G.length,_e=pe>>>1;fe<_e;){var Me=2*(fe+1)-1,Ne=G[Me],we=Me+1,gt=G[we];if(0>o(Ne,re))we<pe&&0>o(gt,Ne)?(G[fe]=gt,G[we]=re,fe=we):(G[fe]=Ne,G[Me]=re,fe=Me);else if(we<pe&&0>o(gt,re))G[fe]=gt,G[we]=re,fe=we;else break e}}return q}function o(G,q){var re=G.sortIndex-q.sortIndex;return re!==0?re:G.id-q.id}if(e.unstable_now=void 0,typeof performance=="object"&&typeof performance.now=="function"){var c=performance;e.unstable_now=function(){return c.now()}}else{var u=Date,d=u.now();e.unstable_now=function(){return u.now()-d}}var h=[],g=[],_=1,m=null,E=3,M=!1,R=!1,C=!1,S=typeof setTimeout=="function"?setTimeout:null,v=typeof clearTimeout=="function"?clearTimeout:null,T=typeof setImmediate<"u"?setImmediate:null;function D(G){for(var q=i(g);q!==null;){if(q.callback===null)s(g);else if(q.startTime<=G)s(g),q.sortIndex=q.expirationTime,a(h,q);else break;q=i(g)}}function U(G){if(C=!1,D(G),!R)if(i(h)!==null)R=!0,W();else{var q=i(g);q!==null&&k(U,q.startTime-G)}}var L=!1,N=-1,z=5,P=-1;function x(){return!(e.unstable_now()-P<z)}function y(){if(L){var G=e.unstable_now();P=G;var q=!0;try{e:{R=!1,C&&(C=!1,v(N),N=-1),M=!0;var re=E;try{t:{for(D(G),m=i(h);m!==null&&!(m.expirationTime>G&&x());){var fe=m.callback;if(typeof fe=="function"){m.callback=null,E=m.priorityLevel;var pe=fe(m.expirationTime<=G);if(G=e.unstable_now(),typeof pe=="function"){m.callback=pe,D(G),q=!0;break t}m===i(h)&&s(h),D(G)}else s(h);m=i(h)}if(m!==null)q=!0;else{var _e=i(g);_e!==null&&k(U,_e.startTime-G),q=!1}}break e}finally{m=null,E=re,M=!1}q=void 0}}finally{q?B():L=!1}}}var B;if(typeof T=="function")B=function(){T(y)};else if(typeof MessageChannel<"u"){var Z=new MessageChannel,j=Z.port2;Z.port1.onmessage=y,B=function(){j.postMessage(null)}}else B=function(){S(y,0)};function W(){L||(L=!0,B())}function k(G,q){N=S(function(){G(e.unstable_now())},q)}e.unstable_IdlePriority=5,e.unstable_ImmediatePriority=1,e.unstable_LowPriority=4,e.unstable_NormalPriority=3,e.unstable_Profiling=null,e.unstable_UserBlockingPriority=2,e.unstable_cancelCallback=function(G){G.callback=null},e.unstable_continueExecution=function(){R||M||(R=!0,W())},e.unstable_forceFrameRate=function(G){0>G||125<G?console.error("forceFrameRate takes a positive int between 0 and 125, forcing frame rates higher than 125 fps is not supported"):z=0<G?Math.floor(1e3/G):5},e.unstable_getCurrentPriorityLevel=function(){return E},e.unstable_getFirstCallbackNode=function(){return i(h)},e.unstable_next=function(G){switch(E){case 1:case 2:case 3:var q=3;break;default:q=E}var re=E;E=q;try{return G()}finally{E=re}},e.unstable_pauseExecution=function(){},e.unstable_requestPaint=function(){},e.unstable_runWithPriority=function(G,q){switch(G){case 1:case 2:case 3:case 4:case 5:break;default:G=3}var re=E;E=G;try{return q()}finally{E=re}},e.unstable_scheduleCallback=function(G,q,re){var fe=e.unstable_now();switch(typeof re=="object"&&re!==null?(re=re.delay,re=typeof re=="number"&&0<re?fe+re:fe):re=fe,G){case 1:var pe=-1;break;case 2:pe=250;break;case 5:pe=1073741823;break;case 4:pe=1e4;break;default:pe=5e3}return pe=re+pe,G={id:_++,callback:q,priorityLevel:G,startTime:re,expirationTime:pe,sortIndex:-1},re>fe?(G.sortIndex=re,a(g,G),i(h)===null&&G===i(g)&&(C?(v(N),N=-1):C=!0,k(U,re-fe))):(G.sortIndex=pe,a(h,G),R||M||(R=!0,W())),G},e.unstable_shouldYield=x,e.unstable_wrapCallback=function(G){var q=E;return function(){var re=E;E=q;try{return G.apply(this,arguments)}finally{E=re}}}})(Qu)),Qu}var Km;function r_(){return Km||(Km=1,Ku.exports=fC()),Ku.exports}/**
 * @license React
 * react-reconciler.production.js
 *
 * Copyright (c) Meta Platforms, Inc. and affiliates.
 *
 * This source code is licensed under the MIT license found in the
 * LICENSE file in the root directory of this source tree.
 */var Qm;function dC(){return Qm||(Qm=1,(function(e){e.exports=function(a){function i(t,n,r,l){return new p0(t,n,r,l)}function s(){}function o(t){var n="https://react.dev/errors/"+t;if(1<arguments.length){n+="?args[]="+encodeURIComponent(arguments[1]);for(var r=2;r<arguments.length;r++)n+="&args[]="+encodeURIComponent(arguments[r])}return"Minified React error #"+t+"; visit "+n+" for the full message or use the non-minified dev environment for full errors and additional helpful warnings."}function c(t){return t===null||typeof t!="object"?null:(t=Fp&&t[Fp]||t["@@iterator"],typeof t=="function"?t:null)}function u(t){if(t==null)return null;if(typeof t=="function")return t.$$typeof===S0?null:t.displayName||t.name||null;if(typeof t=="string")return t;switch(t){case Zr:return"Fragment";case qr:return"Portal";case au:return"Profiler";case Pp:return"StrictMode";case su:return"Suspense";case ou:return"SuspenseList"}if(typeof t=="object")switch(t.$$typeof){case Ha:return(t.displayName||"Context")+".Provider";case Ip:return(t._context.displayName||"Context")+".Consumer";case ru:var n=t.render;return t=t.displayName,t||(t=n.displayName||n.name||"",t=t!==""?"ForwardRef("+t+")":"ForwardRef"),t;case lu:return n=t.displayName||null,n!==null?n:u(t.type)||"Memo";case za:n=t._payload,t=t._init;try{return u(t(n))}catch{}}return null}function d(t){if(cu===void 0)try{throw Error()}catch(r){var n=r.stack.trim().match(/\n( *(at )?)/);cu=n&&n[1]||"",Hp=-1<r.stack.indexOf(`
    at`)?" (<anonymous>)":-1<r.stack.indexOf("@")?"@unknown:0:0":""}return`
`+cu+t+Hp}function h(t,n){if(!t||uu)return"";uu=!0;var r=Error.prepareStackTrace;Error.prepareStackTrace=void 0;try{var l={DetermineComponentFrameRoot:function(){try{if(n){var $e=function(){throw Error()};if(Object.defineProperty($e.prototype,"props",{set:function(){throw Error()}}),typeof Reflect=="object"&&Reflect.construct){try{Reflect.construct($e,[])}catch(Ut){var it=Ut}Reflect.construct(t,[],$e)}else{try{$e.call()}catch(Ut){it=Ut}t.call($e.prototype)}}else{try{throw Error()}catch(Ut){it=Ut}($e=t())&&typeof $e.catch=="function"&&$e.catch(function(){})}}catch(Ut){if(Ut&&it&&typeof Ut.stack=="string")return[Ut.stack,it.stack]}return[null,null]}};l.DetermineComponentFrameRoot.displayName="DetermineComponentFrameRoot";var f=Object.getOwnPropertyDescriptor(l.DetermineComponentFrameRoot,"name");f&&f.configurable&&Object.defineProperty(l.DetermineComponentFrameRoot,"name",{value:"DetermineComponentFrameRoot"});var p=l.DetermineComponentFrameRoot(),O=p[0],Y=p[1];if(O&&Y){var ae=O.split(`
`),Se=Y.split(`
`);for(f=l=0;l<ae.length&&!ae[l].includes("DetermineComponentFrameRoot");)l++;for(;f<Se.length&&!Se[f].includes("DetermineComponentFrameRoot");)f++;if(l===ae.length||f===Se.length)for(l=ae.length-1,f=Se.length-1;1<=l&&0<=f&&ae[l]!==Se[f];)f--;for(;1<=l&&0<=f;l--,f--)if(ae[l]!==Se[f]){if(l!==1||f!==1)do if(l--,f--,0>f||ae[l]!==Se[f]){var Ve=`
`+ae[l].replace(" at new "," at ");return t.displayName&&Ve.includes("<anonymous>")&&(Ve=Ve.replace("<anonymous>",t.displayName)),Ve}while(1<=l&&0<=f);break}}}finally{uu=!1,Error.prepareStackTrace=r}return(r=t?t.displayName||t.name:"")?d(r):""}function g(t){switch(t.tag){case 26:case 27:case 5:return d(t.type);case 16:return d("Lazy");case 13:return d("Suspense");case 19:return d("SuspenseList");case 0:case 15:return t=h(t.type,!1),t;case 11:return t=h(t.type.render,!1),t;case 1:return t=h(t.type,!0),t;default:return""}}function _(t){try{var n="";do n+=g(t),t=t.return;while(t);return n}catch(r){return`
Error generating stack: `+r.message+`
`+r.stack}}function m(t){var n=t,r=t;if(t.alternate)for(;n.return;)n=n.return;else{t=n;do n=t,(n.flags&4098)!==0&&(r=n.return),t=n.return;while(t)}return n.tag===3?r:null}function E(t){if(m(t)!==t)throw Error(o(188))}function M(t){var n=t.alternate;if(!n){if(n=m(t),n===null)throw Error(o(188));return n!==t?null:t}for(var r=t,l=n;;){var f=r.return;if(f===null)break;var p=f.alternate;if(p===null){if(l=f.return,l!==null){r=l;continue}break}if(f.child===p.child){for(p=f.child;p;){if(p===r)return E(f),t;if(p===l)return E(f),n;p=p.sibling}throw Error(o(188))}if(r.return!==l.return)r=f,l=p;else{for(var O=!1,Y=f.child;Y;){if(Y===r){O=!0,r=f,l=p;break}if(Y===l){O=!0,l=f,r=p;break}Y=Y.sibling}if(!O){for(Y=p.child;Y;){if(Y===r){O=!0,r=p,l=f;break}if(Y===l){O=!0,l=p,r=f;break}Y=Y.sibling}if(!O)throw Error(o(189))}}if(r.alternate!==l)throw Error(o(190))}if(r.tag!==3)throw Error(o(188));return r.stateNode.current===r?t:n}function R(t){var n=t.tag;if(n===5||n===26||n===27||n===6)return t;for(t=t.child;t!==null;){if(n=R(t),n!==null)return n;t=t.sibling}return null}function C(t){var n=t.tag;if(n===5||n===26||n===27||n===6)return t;for(t=t.child;t!==null;){if(t.tag!==4&&(n=C(t),n!==null))return n;t=t.sibling}return null}function S(t){return{current:t}}function v(t){0>Qr||(t.current=vu[Qr],vu[Qr]=null,Qr--)}function T(t,n){Qr++,vu[Qr]=t.current,t.current=n}function D(t){return t>>>=0,t===0?32:31-(PE(t)/IE|0)|0}function U(t){var n=t&42;if(n!==0)return n;switch(t&-t){case 1:return 1;case 2:return 2;case 4:return 4;case 8:return 8;case 16:return 16;case 32:return 32;case 64:return 64;case 128:case 256:case 512:case 1024:case 2048:case 4096:case 8192:case 16384:case 32768:case 65536:case 131072:case 262144:case 524288:case 1048576:case 2097152:return t&4194176;case 4194304:case 8388608:case 16777216:case 33554432:return t&62914560;case 67108864:return 67108864;case 134217728:return 134217728;case 268435456:return 268435456;case 536870912:return 536870912;case 1073741824:return 0;default:return t}}function L(t,n){var r=t.pendingLanes;if(r===0)return 0;var l=0,f=t.suspendedLanes,p=t.pingedLanes,O=t.warmLanes;t=t.finishedLanes!==0;var Y=r&134217727;return Y!==0?(r=Y&~f,r!==0?l=U(r):(p&=Y,p!==0?l=U(p):t||(O=Y&~O,O!==0&&(l=U(O))))):(Y=r&~f,Y!==0?l=U(Y):p!==0?l=U(p):t||(O=r&~O,O!==0&&(l=U(O)))),l===0?0:n!==0&&n!==l&&(n&f)===0&&(f=l&-l,O=n&-n,f>=O||f===32&&(O&4194176)!==0)?n:l}function N(t,n){return(t.pendingLanes&~(t.suspendedLanes&~t.pingedLanes)&n)===0}function z(t,n){switch(t){case 1:case 2:case 4:case 8:return n+250;case 16:case 32:case 64:case 128:case 256:case 512:case 1024:case 2048:case 4096:case 8192:case 16384:case 32768:case 65536:case 131072:case 262144:case 524288:case 1048576:case 2097152:return n+5e3;case 4194304:case 8388608:case 16777216:case 33554432:return-1;case 67108864:case 134217728:case 268435456:case 536870912:case 1073741824:return-1;default:return-1}}function P(){var t=Jo;return Jo<<=1,(Jo&4194176)===0&&(Jo=128),t}function x(){var t=$o;return $o<<=1,($o&62914560)===0&&($o=4194304),t}function y(t){for(var n=[],r=0;31>r;r++)n.push(t);return n}function B(t,n){t.pendingLanes|=n,n!==268435456&&(t.suspendedLanes=0,t.pingedLanes=0,t.warmLanes=0)}function Z(t,n,r,l,f,p){var O=t.pendingLanes;t.pendingLanes=r,t.suspendedLanes=0,t.pingedLanes=0,t.warmLanes=0,t.expiredLanes&=r,t.entangledLanes&=r,t.errorRecoveryDisabledLanes&=r,t.shellSuspendCounter=0;var Y=t.entanglements,ae=t.expirationTimes,Se=t.hiddenUpdates;for(r=O&~r;0<r;){var Ve=31-Ri(r),$e=1<<Ve;Y[Ve]=0,ae[Ve]=-1;var it=Se[Ve];if(it!==null)for(Se[Ve]=null,Ve=0;Ve<it.length;Ve++){var Ut=it[Ve];Ut!==null&&(Ut.lane&=-536870913)}r&=~$e}l!==0&&j(t,l,0),p!==0&&f===0&&t.tag!==0&&(t.suspendedLanes|=p&~(O&~n))}function j(t,n,r){t.pendingLanes|=n,t.suspendedLanes&=~n;var l=31-Ri(n);t.entangledLanes|=n,t.entanglements[l]=t.entanglements[l]|1073741824|r&4194218}function W(t,n){var r=t.entangledLanes|=n;for(t=t.entanglements;r;){var l=31-Ri(r),f=1<<l;f&n|t[l]&n&&(t[l]|=n),r&=~f}}function k(t){return t&=-t,2<t?8<t?(t&134217727)!==0?32:268435456:8:2}function G(t){if(Ci&&typeof Ci.onCommitFiberRoot=="function")try{Ci.onCommitFiberRoot(Ws,t,void 0,(t.current.flags&128)===128)}catch{}}function q(t){if(typeof GE=="function"&&VE(t),Ci&&typeof Ci.setStrictMode=="function")try{Ci.setStrictMode(Ws,t)}catch{}}function re(t,n){return t===n&&(t!==0||1/t===1/n)||t!==t&&n!==n}function fe(t,n){if(typeof t=="object"&&t!==null){var r=fm.get(t);return r!==void 0?r:(n={value:t,source:n,stack:_(n)},fm.set(t,n),n)}return{value:t,source:n,stack:_(n)}}function pe(t,n){$r[es++]=nl,$r[es++]=tl,tl=t,nl=n}function _e(t,n,r){Hi[zi++]=Ma,Hi[zi++]=ya,Hi[zi++]=hr,hr=t;var l=Ma;t=ya;var f=32-Ri(l)-1;l&=~(1<<f),r+=1;var p=32-Ri(n)+f;if(30<p){var O=f-f%5;p=(l&(1<<O)-1).toString(32),l>>=O,f-=O,Ma=1<<32-Ri(n)+f|r<<f|l,ya=p+t}else Ma=1<<p|r<<f|l,ya=t}function Me(t){t.return!==null&&(pe(t,1),_e(t,1,0))}function Ne(t){for(;t===tl;)tl=$r[--es],$r[es]=null,nl=$r[--es],$r[es]=null;for(;t===hr;)hr=Hi[--zi],Hi[zi]=null,ya=Hi[--zi],Hi[zi]=null,Ma=Hi[--zi],Hi[zi]=null}function we(t,n){T(Va,n),T(ks,t),T($n,null),t=M0(n),v($n),T($n,t)}function gt(){v($n),v(ks),v(Va)}function ce(t){t.memoizedState!==null&&T(il,t);var n=$n.current,r=y0(n,t.type);n!==r&&(T(ks,t),T($n,r))}function xe(t){ks.current===t&&(v($n),v(ks)),il.current===t&&(v(il),Ta?dr._currentValue=Kr:dr._currentValue2=Kr)}function Ge(t){var n=Error(o(418,""));throw _t(fe(n,t)),Eu}function St(t,n){if(!Bi)throw Error(o(175));gE(t.stateNode,t.type,t.memoizedProps,n,t)||Ge(t)}function Ze(t){for(di=t.return;di;)switch(di.tag){case 3:case 27:la=!0;return;case 5:case 13:la=!1;return;default:di=di.return}}function at(t){if(!Bi||t!==di)return!1;if(!qt)return Ze(t),qt=!0,!1;var n=!1;if(ri?t.tag!==3&&t.tag!==27&&(t.tag!==5||em(t.type)&&!Qo(t.type,t.memoizedProps))&&(n=!0):t.tag!==3&&(t.tag!==5||em(t.type)&&!Qo(t.type,t.memoizedProps))&&(n=!0),n&&si&&Ge(t),Ze(t),t.tag===13){if(!Bi)throw Error(o(316));if(t=t.memoizedState,t=t!==null?t.dehydrated:null,!t)throw Error(o(317));si=SE(t)}else si=di?Jp(t.stateNode):null;return!0}function Wt(){Bi&&(si=di=null,qt=!1)}function _t(t){ta===null?ta=[t]:ta.push(t)}function Ct(){for(var t=ts,n=Su=ts=0;n<t;){var r=Gi[n];Gi[n++]=null;var l=Gi[n];Gi[n++]=null;var f=Gi[n];Gi[n++]=null;var p=Gi[n];if(Gi[n++]=null,l!==null&&f!==null){var O=l.pending;O===null?f.next=f:(f.next=O.next,O.next=f),l.pending=f}p!==0&&Q(r,f,p)}}function Nt(t,n,r,l){Gi[ts++]=t,Gi[ts++]=n,Gi[ts++]=r,Gi[ts++]=l,Su|=l,t.lanes|=l,t=t.alternate,t!==null&&(t.lanes|=l)}function Tt(t,n,r,l){return Nt(t,n,r,l),$t(t)}function Pt(t,n){return Nt(t,null,null,n),$t(t)}function Q(t,n,r){t.lanes|=r;var l=t.alternate;l!==null&&(l.lanes|=r);for(var f=!1,p=t.return;p!==null;)p.childLanes|=r,l=p.alternate,l!==null&&(l.childLanes|=r),p.tag===22&&(t=p.stateNode,t===null||t._visibility&1||(f=!0)),t=p,p=p.return;f&&n!==null&&t.tag===3&&(p=t.stateNode,f=31-Ri(r),p=p.hiddenUpdates,t=p[f],t===null?p[f]=[n]:t.push(n),n.lane=r|536870912)}function $t(t){if(50<eo)throw eo=0,Iu=null,Error(o(185));for(var n=t.return;n!==null;)t=n,n=t.return;return t.tag===3?t.stateNode:null}function bt(t){t!==ns&&t.next===null&&(ns===null?al=ns=t:ns=ns.next=t),rl=!0,xu||(xu=!0,ge(ot))}function Ft(t,n){if(!Tu&&rl){Tu=!0;do for(var r=!1,l=al;l!==null;){if(t!==0){var f=l.pendingLanes;if(f===0)var p=0;else{var O=l.suspendedLanes,Y=l.pingedLanes;p=(1<<31-Ri(42|t)+1)-1,p&=f&~(O&~Y),p=p&201326677?p&201326677|1:p?p|2:0}p!==0&&(r=!0,te(l,p))}else p=jt,p=L(l,l===mn?p:0),(p&3)===0||N(l,p)||(r=!0,te(l,p));l=l.next}while(r);Tu=!1}}function ot(){rl=xu=!1;var t=0;is!==0&&(N0()&&(t=is),is=0);for(var n=ea(),r=null,l=al;l!==null;){var f=l.next,p=H(l,n);p===0?(l.next=null,r===null?al=f:r.next=f,f===null&&(ns=r)):(r=l,(t!==0||(p&3)!==0)&&(rl=!0)),l=f}Ft(t)}function H(t,n){for(var r=t.suspendedLanes,l=t.pingedLanes,f=t.expirationTimes,p=t.pendingLanes&-62914561;0<p;){var O=31-Ri(p),Y=1<<O,ae=f[O];ae===-1?((Y&r)===0||(Y&l)!==0)&&(f[O]=z(Y,n)):ae<=n&&(t.expiredLanes|=Y),p&=~Y}if(n=mn,r=jt,r=L(t,t===n?r:0),l=t.callbackNode,r===0||t===n&&vn===2||t.cancelPendingCommit!==null)return l!==null&&l!==null&&gu(l),t.callbackNode=null,t.callbackPriority=0;if((r&3)===0||N(t,r)){if(n=r&-r,n===t.callbackPriority)return n;switch(l!==null&&gu(l),k(r)){case 2:case 8:r=HE;break;case 32:r=_u;break;case 268435456:r=zE;break;default:r=_u}return l=A.bind(null,t),r=el(r,l),t.callbackPriority=n,t.callbackNode=r,n}return l!==null&&l!==null&&gu(l),t.callbackPriority=2,t.callbackNode=null,2}function A(t,n){var r=t.callbackNode;if(cr()&&t.callbackNode!==r)return null;var l=jt;return l=L(t,t===mn?l:0),l===0?null:(pp(t,l,n),H(t,ea()),t.callbackNode!=null&&t.callbackNode===r?A.bind(null,t):null)}function te(t,n){if(cr())return null;pp(t,n,!0)}function ge(t){F0?H0(function(){(fn&6)!==0?el(um,t):t()}):el(um,t)}function Ee(){return is===0&&(is=P()),is}function ve(t,n){if(js===null){var r=js=[];Mu=0,as=Ee(),rs={status:"pending",value:void 0,then:function(l){r.push(l)}}}return Mu++,n.then(rt,rt),n}function rt(){if(--Mu===0&&js!==null){rs!==null&&(rs.status="fulfilled");var t=js;js=null,as=0,rs=null;for(var n=0;n<t.length;n++)(0,t[n])()}}function je(t,n){var r=[],l={status:"pending",value:null,reason:null,then:function(f){r.push(f)}};return t.then(function(){l.status="fulfilled",l.value=n;for(var f=0;f<r.length;f++)(0,r[f])(n)},function(f){for(l.status="rejected",l.reason=f,f=0;f<r.length;f++)(0,r[f])(void 0)}),l}function st(t){t.updateQueue={baseState:t.memoizedState,firstBaseUpdate:null,lastBaseUpdate:null,shared:{pending:null,lanes:0,hiddenCallbacks:null},callbacks:null}}function mt(t,n){t=t.updateQueue,n.updateQueue===t&&(n.updateQueue={baseState:t.baseState,firstBaseUpdate:t.firstBaseUpdate,lastBaseUpdate:t.lastBaseUpdate,shared:t.shared,callbacks:null})}function ye(t){return{lane:t,tag:0,payload:null,callback:null,next:null}}function Ce(t,n,r){var l=t.updateQueue;if(l===null)return null;if(l=l.shared,(fn&2)!==0){var f=l.pending;return f===null?n.next=n:(n.next=f.next,f.next=n),l.pending=n,n=$t(t),Q(t,null,r),n}return Nt(t,l,n,r),$t(t)}function tt(t,n,r){if(n=n.updateQueue,n!==null&&(n=n.shared,(r&4194176)!==0)){var l=n.lanes;l&=t.pendingLanes,r|=l,n.lanes=r,W(t,r)}}function nt(t,n){var r=t.updateQueue,l=t.alternate;if(l!==null&&(l=l.updateQueue,r===l)){var f=null,p=null;if(r=r.firstBaseUpdate,r!==null){do{var O={lane:r.lane,tag:r.tag,payload:r.payload,callback:null,next:null};p===null?f=p=O:p=p.next=O,r=r.next}while(r!==null);p===null?f=p=n:p=p.next=n}else f=p=n;r={baseState:l.baseState,firstBaseUpdate:f,lastBaseUpdate:p,shared:l.shared,callbacks:l.callbacks},t.updateQueue=r;return}t=r.lastBaseUpdate,t===null?r.firstBaseUpdate=n:t.next=n,r.lastBaseUpdate=n}function Le(){if(yu){var t=rs;if(t!==null)throw t}}function ct(t,n,r,l){yu=!1;var f=t.updateQueue;Xa=!1;var p=f.firstBaseUpdate,O=f.lastBaseUpdate,Y=f.shared.pending;if(Y!==null){f.shared.pending=null;var ae=Y,Se=ae.next;ae.next=null,O===null?p=Se:O.next=Se,O=ae;var Ve=t.alternate;Ve!==null&&(Ve=Ve.updateQueue,Y=Ve.lastBaseUpdate,Y!==O&&(Y===null?Ve.firstBaseUpdate=Se:Y.next=Se,Ve.lastBaseUpdate=ae))}if(p!==null){var $e=f.baseState;O=0,Ve=Se=ae=null,Y=p;do{var it=Y.lane&-536870913,Ut=it!==Y.lane;if(Ut?(jt&it)===it:(l&it)===it){it!==0&&it===as&&(yu=!0),Ve!==null&&(Ve=Ve.next={lane:0,tag:Y.tag,payload:Y.payload,callback:null,next:null});e:{var Wi=t,to=Y;it=n;var Tr=r;switch(to.tag){case 1:if(Wi=to.payload,typeof Wi=="function"){$e=Wi.call(Tr,$e,it);break e}$e=Wi;break e;case 3:Wi.flags=Wi.flags&-65537|128;case 0:if(Wi=to.payload,it=typeof Wi=="function"?Wi.call(Tr,$e,it):Wi,it==null)break e;$e=iu({},$e,it);break e;case 2:Xa=!0}}it=Y.callback,it!==null&&(t.flags|=64,Ut&&(t.flags|=8192),Ut=f.callbacks,Ut===null?f.callbacks=[it]:Ut.push(it))}else Ut={lane:it,tag:Y.tag,payload:Y.payload,callback:Y.callback,next:null},Ve===null?(Se=Ve=Ut,ae=$e):Ve=Ve.next=Ut,O|=it;if(Y=Y.next,Y===null){if(Y=f.shared.pending,Y===null)break;Ut=Y,Y=Ut.next,Ut.next=null,f.lastBaseUpdate=Ut,f.shared.pending=null}}while(!0);Ve===null&&(ae=$e),f.baseState=ae,f.firstBaseUpdate=Se,f.lastBaseUpdate=Ve,p===null&&(f.shared.lanes=0),ja|=O,t.lanes=O,t.memoizedState=$e}}function ee(t,n){if(typeof t!="function")throw Error(o(191,t));t.call(n)}function de(t,n){var r=t.callbacks;if(r!==null)for(t.callbacks=null,t=0;t<r.length;t++)ee(r[t],n)}function Oe(t,n){if(Ui(t,n))return!0;if(typeof t!="object"||t===null||typeof n!="object"||n===null)return!1;var r=Object.keys(t),l=Object.keys(n);if(r.length!==l.length)return!1;for(l=0;l<r.length;l++){var f=r[l];if(!XE.call(n,f)||!Ui(t[f],n[f]))return!1}return!0}function Qe(t){return t=t.status,t==="fulfilled"||t==="rejected"}function De(){}function Te(t,n,r){switch(r=t[r],r===void 0?t.push(n):r!==n&&(n.then(De,De),n=r),n.status){case"fulfilled":return n.value;case"rejected":throw t=n.reason,t===Ys?Error(o(483)):t;default:if(typeof n.status=="string")n.then(De,De);else{if(t=mn,t!==null&&100<t.shellSuspendCounter)throw Error(o(482));t=n,t.status="pending",t.then(function(l){if(n.status==="pending"){var f=n;f.status="fulfilled",f.value=l}},function(l){if(n.status==="pending"){var f=n;f.status="rejected",f.reason=l}})}switch(n.status){case"fulfilled":return n.value;case"rejected":throw t=n.reason,t===Ys?Error(o(483)):t}throw ss=n,Ys}}function ke(){if(ss===null)throw Error(o(459));var t=ss;return ss=null,t}function Et(t){var n=qs;return qs+=1,os===null&&(os=[]),Te(os,t,n)}function kt(t,n){n=n.props.ref,t.ref=n!==void 0?n:null}function Vt(t,n){throw n.$$typeof===g0?Error(o(525)):(t=Object.prototype.toString.call(n),Error(o(31,t==="[object Object]"?"object with keys {"+Object.keys(n).join(", ")+"}":t)))}function ci(t){var n=t._init;return n(t._payload)}function mi(t){function n(oe,ie){if(t){var ue=oe.deletions;ue===null?(oe.deletions=[ie],oe.flags|=16):ue.push(ie)}}function r(oe,ie){if(!t)return null;for(;ie!==null;)n(oe,ie),ie=ie.sibling;return null}function l(oe){for(var ie=new Map;oe!==null;)oe.key!==null?ie.set(oe.key,oe):ie.set(oe.index,oe),oe=oe.sibling;return ie}function f(oe,ie){return oe=Fa(oe,ie),oe.index=0,oe.sibling=null,oe}function p(oe,ie,ue){return oe.index=ue,t?(ue=oe.alternate,ue!==null?(ue=ue.index,ue<ie?(oe.flags|=33554434,ie):ue):(oe.flags|=33554434,ie)):(oe.flags|=1048576,ie)}function O(oe){return t&&oe.alternate===null&&(oe.flags|=33554434),oe}function Y(oe,ie,ue,He){return ie===null||ie.tag!==6?(ie=eu(ue,oe.mode,He),ie.return=oe,ie):(ie=f(ie,ue),ie.return=oe,ie)}function ae(oe,ie,ue,He){var pt=ue.type;return pt===Zr?Ve(oe,ie,ue.props.children,He,ue.key):ie!==null&&(ie.elementType===pt||typeof pt=="object"&&pt!==null&&pt.$$typeof===za&&ci(pt)===ie.type)?(ie=f(ie,ue.props),kt(ie,ue),ie.return=oe,ie):(ie=qo(ue.type,ue.key,ue.props,null,oe.mode,He),kt(ie,ue),ie.return=oe,ie)}function Se(oe,ie,ue,He){return ie===null||ie.tag!==4||ie.stateNode.containerInfo!==ue.containerInfo||ie.stateNode.implementation!==ue.implementation?(ie=tu(ue,oe.mode,He),ie.return=oe,ie):(ie=f(ie,ue.children||[]),ie.return=oe,ie)}function Ve(oe,ie,ue,He,pt){return ie===null||ie.tag!==7?(ie=ur(ue,oe.mode,He,pt),ie.return=oe,ie):(ie=f(ie,ue),ie.return=oe,ie)}function $e(oe,ie,ue){if(typeof ie=="string"&&ie!==""||typeof ie=="number"||typeof ie=="bigint")return ie=eu(""+ie,oe.mode,ue),ie.return=oe,ie;if(typeof ie=="object"&&ie!==null){switch(ie.$$typeof){case Zo:return ue=qo(ie.type,ie.key,ie.props,null,oe.mode,ue),kt(ue,ie),ue.return=oe,ue;case qr:return ie=tu(ie,oe.mode,ue),ie.return=oe,ie;case za:var He=ie._init;return ie=He(ie._payload),$e(oe,ie,ue)}if(Ko(ie)||c(ie))return ie=ur(ie,oe.mode,ue,null),ie.return=oe,ie;if(typeof ie.then=="function")return $e(oe,Et(ie),ue);if(ie.$$typeof===Ha)return $e(oe,Vo(oe,ie),ue);Vt(oe,ie)}return null}function it(oe,ie,ue,He){var pt=ie!==null?ie.key:null;if(typeof ue=="string"&&ue!==""||typeof ue=="number"||typeof ue=="bigint")return pt!==null?null:Y(oe,ie,""+ue,He);if(typeof ue=="object"&&ue!==null){switch(ue.$$typeof){case Zo:return ue.key===pt?ae(oe,ie,ue,He):null;case qr:return ue.key===pt?Se(oe,ie,ue,He):null;case za:return pt=ue._init,ue=pt(ue._payload),it(oe,ie,ue,He)}if(Ko(ue)||c(ue))return pt!==null?null:Ve(oe,ie,ue,He,null);if(typeof ue.then=="function")return it(oe,ie,Et(ue),He);if(ue.$$typeof===Ha)return it(oe,ie,Vo(oe,ue),He);Vt(oe,ue)}return null}function Ut(oe,ie,ue,He,pt){if(typeof He=="string"&&He!==""||typeof He=="number"||typeof He=="bigint")return oe=oe.get(ue)||null,Y(ie,oe,""+He,pt);if(typeof He=="object"&&He!==null){switch(He.$$typeof){case Zo:return oe=oe.get(He.key===null?ue:He.key)||null,ae(ie,oe,He,pt);case qr:return oe=oe.get(He.key===null?ue:He.key)||null,Se(ie,oe,He,pt);case za:var En=He._init;return He=En(He._payload),Ut(oe,ie,ue,He,pt)}if(Ko(He)||c(He))return oe=oe.get(ue)||null,Ve(ie,oe,He,pt,null);if(typeof He.then=="function")return Ut(oe,ie,ue,Et(He),pt);if(He.$$typeof===Ha)return Ut(oe,ie,ue,Vo(ie,He),pt);Vt(ie,He)}return null}function Wi(oe,ie,ue,He){for(var pt=null,En=null,Mt=ie,Zt=ie=0,Yn=null;Mt!==null&&Zt<ue.length;Zt++){Mt.index>Zt?(Yn=Mt,Mt=null):Yn=Mt.sibling;var Kt=it(oe,Mt,ue[Zt],He);if(Kt===null){Mt===null&&(Mt=Yn);break}t&&Mt&&Kt.alternate===null&&n(oe,Mt),ie=p(Kt,ie,Zt),En===null?pt=Kt:En.sibling=Kt,En=Kt,Mt=Yn}if(Zt===ue.length)return r(oe,Mt),qt&&pe(oe,Zt),pt;if(Mt===null){for(;Zt<ue.length;Zt++)Mt=$e(oe,ue[Zt],He),Mt!==null&&(ie=p(Mt,ie,Zt),En===null?pt=Mt:En.sibling=Mt,En=Mt);return qt&&pe(oe,Zt),pt}for(Mt=l(Mt);Zt<ue.length;Zt++)Yn=Ut(Mt,oe,Zt,ue[Zt],He),Yn!==null&&(t&&Yn.alternate!==null&&Mt.delete(Yn.key===null?Zt:Yn.key),ie=p(Yn,ie,Zt),En===null?pt=Yn:En.sibling=Yn,En=Yn);return t&&Mt.forEach(function(qa){return n(oe,qa)}),qt&&pe(oe,Zt),pt}function to(oe,ie,ue,He){if(ue==null)throw Error(o(151));for(var pt=null,En=null,Mt=ie,Zt=ie=0,Yn=null,Kt=ue.next();Mt!==null&&!Kt.done;Zt++,Kt=ue.next()){Mt.index>Zt?(Yn=Mt,Mt=null):Yn=Mt.sibling;var qa=it(oe,Mt,Kt.value,He);if(qa===null){Mt===null&&(Mt=Yn);break}t&&Mt&&qa.alternate===null&&n(oe,Mt),ie=p(qa,ie,Zt),En===null?pt=qa:En.sibling=qa,En=qa,Mt=Yn}if(Kt.done)return r(oe,Mt),qt&&pe(oe,Zt),pt;if(Mt===null){for(;!Kt.done;Zt++,Kt=ue.next())Kt=$e(oe,Kt.value,He),Kt!==null&&(ie=p(Kt,ie,Zt),En===null?pt=Kt:En.sibling=Kt,En=Kt);return qt&&pe(oe,Zt),pt}for(Mt=l(Mt);!Kt.done;Zt++,Kt=ue.next())Kt=Ut(Mt,oe,Zt,Kt.value,He),Kt!==null&&(t&&Kt.alternate!==null&&Mt.delete(Kt.key===null?Zt:Kt.key),ie=p(Kt,ie,Zt),En===null?pt=Kt:En.sibling=Kt,En=Kt);return t&&Mt.forEach(function(KE){return n(oe,KE)}),qt&&pe(oe,Zt),pt}function Tr(oe,ie,ue,He){if(typeof ue=="object"&&ue!==null&&ue.type===Zr&&ue.key===null&&(ue=ue.props.children),typeof ue=="object"&&ue!==null){switch(ue.$$typeof){case Zo:e:{for(var pt=ue.key;ie!==null;){if(ie.key===pt){if(pt=ue.type,pt===Zr){if(ie.tag===7){r(oe,ie.sibling),He=f(ie,ue.props.children),He.return=oe,oe=He;break e}}else if(ie.elementType===pt||typeof pt=="object"&&pt!==null&&pt.$$typeof===za&&ci(pt)===ie.type){r(oe,ie.sibling),He=f(ie,ue.props),kt(He,ue),He.return=oe,oe=He;break e}r(oe,ie);break}else n(oe,ie);ie=ie.sibling}ue.type===Zr?(He=ur(ue.props.children,oe.mode,He,ue.key),He.return=oe,oe=He):(He=qo(ue.type,ue.key,ue.props,null,oe.mode,He),kt(He,ue),He.return=oe,oe=He)}return O(oe);case qr:e:{for(pt=ue.key;ie!==null;){if(ie.key===pt)if(ie.tag===4&&ie.stateNode.containerInfo===ue.containerInfo&&ie.stateNode.implementation===ue.implementation){r(oe,ie.sibling),He=f(ie,ue.children||[]),He.return=oe,oe=He;break e}else{r(oe,ie);break}else n(oe,ie);ie=ie.sibling}He=tu(ue,oe.mode,He),He.return=oe,oe=He}return O(oe);case za:return pt=ue._init,ue=pt(ue._payload),Tr(oe,ie,ue,He)}if(Ko(ue))return Wi(oe,ie,ue,He);if(c(ue)){if(pt=c(ue),typeof pt!="function")throw Error(o(150));return ue=pt.call(ue),to(oe,ie,ue,He)}if(typeof ue.then=="function")return Tr(oe,ie,Et(ue),He);if(ue.$$typeof===Ha)return Tr(oe,ie,Vo(oe,ue),He);Vt(oe,ue)}return typeof ue=="string"&&ue!==""||typeof ue=="number"||typeof ue=="bigint"?(ue=""+ue,ie!==null&&ie.tag===6?(r(oe,ie.sibling),He=f(ie,ue),He.return=oe,oe=He):(r(oe,ie),He=eu(ue,oe.mode,He),He.return=oe,oe=He),O(oe)):r(oe,ie)}return function(oe,ie,ue,He){try{qs=0;var pt=Tr(oe,ie,ue,He);return os=null,pt}catch(Mt){if(Mt===Ys)throw Mt;var En=i(29,Mt,null,oe.mode);return En.lanes=He,En.return=oe,En}finally{}}}function Vr(t,n){t=Ca,T(ol,t),T(ls,n),Ca=t|n.baseLanes}function La(){T(ol,Ca),T(ls,ls.current)}function Pi(){Ca=ol.current,v(ls),v(ol)}function Ii(t){var n=t.alternate;T(Vn,Vn.current&1),T(Vi,t),ca===null&&(n===null||ls.current!==null||n.memoizedState!==null)&&(ca=t)}function Ki(t){if(t.tag===22){if(T(Vn,Vn.current),T(Vi,t),ca===null){var n=t.alternate;n!==null&&n.memoizedState!==null&&(ca=t)}}else Kn()}function Kn(){T(Vn,Vn.current),T(Vi,Vi.current)}function vt(t){v(Vi),ca===t&&(ca=null),v(Vn)}function Qi(t){for(var n=t;n!==null;){if(n.tag===13){var r=n.memoizedState;if(r!==null&&(r=r.dehydrated,r===null||hu(r)||pu(r)))return n}else if(n.tag===19&&n.memoizedProps.revealOrder!==void 0){if((n.flags&128)!==0)return n}else if(n.child!==null){n.child.return=n,n=n.child;continue}if(n===t)break;for(;n.sibling===null;){if(n.return===null||n.return===t)return null;n=n.return}n.sibling.return=n.return,n=n.sibling}return null}function pn(){throw Error(o(321))}function b(t,n){if(n===null)return!1;for(var r=0;r<n.length&&r<t.length;r++)if(!Ui(t[r],n[r]))return!1;return!0}function I(t,n,r,l,f,p){return Wa=p,It=n,n.memoizedState=null,n.updateQueue=null,n.lanes=0,Rt.H=t===null||t.memoizedState===null?vr:ka,mr=!1,p=r(l,f),mr=!1,cs&&(p=se(n,r,l,f)),K(t),p}function K(t){Rt.H=ua;var n=un!==null&&un.next!==null;if(Wa=0,Fn=un=It=null,ll=!1,Zs=0,us=null,n)throw Error(o(300));t===null||kn||(t=t.dependencies,t!==null&&Go(t)&&(kn=!0))}function se(t,n,r,l){It=t;var f=0;do{if(cs&&(us=null),Zs=0,cs=!1,25<=f)throw Error(o(301));if(f+=1,Fn=un=null,t.updateQueue!=null){var p=t.updateQueue;p.lastEffect=null,p.events=null,p.stores=null,p.memoCache!=null&&(p.memoCache.index=0)}Rt.H=gr,p=n(r,l)}while(cs);return p}function me(){var t=Rt.H,n=t.useState()[0];return n=typeof n.then=="function"?Xe(n):n,t=t.useState()[0],(un!==null?un.memoizedState:null)!==t&&(It.flags|=1024),n}function he(){var t=cl!==0;return cl=0,t}function Fe(t,n,r){n.updateQueue=t.updateQueue,n.flags&=-2053,t.lanes&=~r}function Ue(t){if(ll){for(t=t.memoizedState;t!==null;){var n=t.queue;n!==null&&(n.pending=null),t=t.next}ll=!1}Wa=0,Fn=un=It=null,cs=!1,Zs=cl=0,us=null}function Pe(){var t={memoizedState:null,baseState:null,baseQueue:null,queue:null,next:null};return Fn===null?It.memoizedState=Fn=t:Fn=Fn.next=t,Fn}function Ae(){if(un===null){var t=It.alternate;t=t!==null?t.memoizedState:null}else t=un.next;var n=Fn===null?It.memoizedState:Fn.next;if(n!==null)Fn=n,un=t;else{if(t===null)throw It.alternate===null?Error(o(467)):Error(o(310));un=t,t={memoizedState:un.memoizedState,baseState:un.baseState,baseQueue:un.baseQueue,queue:un.queue,next:null},Fn===null?It.memoizedState=Fn=t:Fn=Fn.next=t}return Fn}function Xe(t){var n=Zs;return Zs+=1,us===null&&(us=[]),t=Te(us,t,n),n=It,(Fn===null?n.memoizedState:Fn.next)===null&&(n=n.alternate,Rt.H=n===null||n.memoizedState===null?vr:ka),t}function ze(t){if(t!==null&&typeof t=="object"){if(typeof t.then=="function")return Xe(t);if(t.$$typeof===Ha)return ii(t)}throw Error(o(438,String(t)))}function w(t){var n=null,r=It.updateQueue;if(r!==null&&(n=r.memoCache),n==null){var l=It.alternate;l!==null&&(l=l.updateQueue,l!==null&&(l=l.memoCache,l!=null&&(n={data:l.data.map(function(f){return f.slice()}),index:0})))}if(n==null&&(n={data:[],index:0}),r===null&&(r=Au(),It.updateQueue=r),r.memoCache=n,r=n.data[n.index],r===void 0)for(r=n.data[n.index]=Array(t),l=0;l<t;l++)r[l]=E0;return n.index++,r}function V(t,n){return typeof n=="function"?n(t):n}function $(t){var n=Ae();return ne(n,un,t)}function ne(t,n,r){var l=t.queue;if(l===null)throw Error(o(311));l.lastRenderedReducer=r;var f=t.baseQueue,p=l.pending;if(p!==null){if(f!==null){var O=f.next;f.next=p.next,p.next=O}n.baseQueue=f=p,l.pending=null}if(p=t.baseState,f===null)t.memoizedState=p;else{n=f.next;var Y=O=null,ae=null,Se=n,Ve=!1;do{var $e=Se.lane&-536870913;if($e!==Se.lane?(jt&$e)===$e:(Wa&$e)===$e){var it=Se.revertLane;if(it===0)ae!==null&&(ae=ae.next={lane:0,revertLane:0,action:Se.action,hasEagerState:Se.hasEagerState,eagerState:Se.eagerState,next:null}),$e===as&&(Ve=!0);else if((Wa&it)===it){Se=Se.next,it===as&&(Ve=!0);continue}else $e={lane:0,revertLane:Se.revertLane,action:Se.action,hasEagerState:Se.hasEagerState,eagerState:Se.eagerState,next:null},ae===null?(Y=ae=$e,O=p):ae=ae.next=$e,It.lanes|=it,ja|=it;$e=Se.action,mr&&r(p,$e),p=Se.hasEagerState?Se.eagerState:r(p,$e)}else it={lane:$e,revertLane:Se.revertLane,action:Se.action,hasEagerState:Se.hasEagerState,eagerState:Se.eagerState,next:null},ae===null?(Y=ae=it,O=p):ae=ae.next=it,It.lanes|=$e,ja|=$e;Se=Se.next}while(Se!==null&&Se!==n);if(ae===null?O=p:ae.next=Y,!Ui(p,t.memoizedState)&&(kn=!0,Ve&&(r=rs,r!==null)))throw r;t.memoizedState=p,t.baseState=O,t.baseQueue=ae,l.lastRenderedState=p}return f===null&&(l.lanes=0),[t.memoizedState,l.dispatch]}function J(t){var n=Ae(),r=n.queue;if(r===null)throw Error(o(311));r.lastRenderedReducer=t;var l=r.dispatch,f=r.pending,p=n.memoizedState;if(f!==null){r.pending=null;var O=f=f.next;do p=t(p,O.action),O=O.next;while(O!==f);Ui(p,n.memoizedState)||(kn=!0),n.memoizedState=p,n.baseQueue===null&&(n.baseState=p),r.lastRenderedState=p}return[p,l]}function be(t,n,r){var l=It,f=Ae(),p=qt;if(p){if(r===void 0)throw Error(o(407));r=r()}else r=n();var O=!Ui((un||f).memoizedState,r);if(O&&(f.memoizedState=r,kn=!0),f=f.queue,Ji(Ye.bind(null,l,f,t),[t]),f.getSnapshot!==n||O||Fn!==null&&Fn.memoizedState.tag&1){if(l.flags|=2048,In(9,Be.bind(null,l,f,r,n),{destroy:void 0},null),mn===null)throw Error(o(349));p||(Wa&60)!==0||Ie(l,n,r)}return r}function Ie(t,n,r){t.flags|=16384,t={getSnapshot:n,value:r},n=It.updateQueue,n===null?(n=Au(),It.updateQueue=n,n.stores=[t]):(r=n.stores,r===null?n.stores=[t]:r.push(t))}function Be(t,n,r,l){n.value=r,n.getSnapshot=l,We(n)&&ut(t)}function Ye(t,n,r){return r(function(){We(n)&&ut(t)})}function We(t){var n=t.getSnapshot;t=t.value;try{var r=n();return!Ui(t,r)}catch{return!0}}function ut(t){var n=Pt(t,2);n!==null&&fi(n,t,2)}function qe(t){var n=Pe();if(typeof t=="function"){var r=t;if(t=r(),mr){q(!0);try{r()}finally{q(!1)}}}return n.memoizedState=n.baseState=t,n.queue={pending:null,lanes:0,dispatch:null,lastRenderedReducer:V,lastRenderedState:t},n}function ft(t,n,r,l){return t.baseState=r,ne(t,un,typeof l=="function"?l:V)}function Lt(t,n,r,l,f){if(Ho(t))throw Error(o(485));if(t=n.action,t!==null){var p={payload:f,action:t,next:null,isTransition:!0,status:"pending",value:null,reason:null,listeners:[],then:function(O){p.listeners.push(O)}};Rt.T!==null?r(!0):p.isTransition=!1,l(p),r=n.pending,r===null?(p.next=n.pending=p,en(n,p)):(p.next=r.next,n.pending=r.next=p)}}function en(t,n){var r=n.action,l=n.payload,f=t.state;if(n.isTransition){var p=Rt.T,O={};Rt.T=O;try{var Y=r(f,l),ae=Rt.S;ae!==null&&ae(O,Y),Bt(t,n,Y)}catch(Se){Je(t,n,Se)}finally{Rt.T=p}}else try{p=r(f,l),Bt(t,n,p)}catch(Se){Je(t,n,Se)}}function Bt(t,n,r){r!==null&&typeof r=="object"&&typeof r.then=="function"?r.then(function(l){dt(t,n,l)},function(l){return Je(t,n,l)}):dt(t,n,r)}function dt(t,n,r){n.status="fulfilled",n.value=r,ht(n),t.state=r,n=t.pending,n!==null&&(r=n.next,r===n?t.pending=null:(r=r.next,n.next=r,en(t,r)))}function Je(t,n,r){var l=t.pending;if(t.pending=null,l!==null){l=l.next;do n.status="rejected",n.reason=r,ht(n),n=n.next;while(n!==l)}t.action=null}function ht(t){t=t.listeners;for(var n=0;n<t.length;n++)(0,t[n])()}function lt(t,n){return n}function rn(t,n){if(qt){var r=mn.formState;if(r!==null){e:{var l=It;if(qt){if(si){var f=uE(si,la);if(f){si=Jp(f),l=fE(f);break e}}Ge(l)}l=!1}l&&(n=r[0])}}r=Pe(),r.memoizedState=r.baseState=n,l={pending:null,lanes:0,dispatch:null,lastRenderedReducer:lt,lastRenderedState:n},r.queue=l,r=Mh.bind(null,It,l),l.dispatch=r,l=qe(!1);var p=Sc.bind(null,It,!1,l.queue);return l=Pe(),f={state:n,dispatch:null,action:t,pending:null},l.queue=f,r=Lt.bind(null,It,f,p,r),f.dispatch=r,l.memoizedState=t,[n,r,!1]}function Qn(t){var n=Ae();return nn(n,un,t)}function nn(t,n,r){n=ne(t,n,lt)[0],t=$(V)[0],n=typeof n=="object"&&n!==null&&typeof n.then=="function"?Xe(n):n;var l=Ae(),f=l.queue,p=f.dispatch;return r!==l.memoizedState&&(It.flags|=2048,In(9,ni.bind(null,f,r),{destroy:void 0},null)),[n,p,t]}function ni(t,n){t.action=n}function sn(t){var n=Ae(),r=un;if(r!==null)return nn(n,r,t);Ae(),n=n.memoizedState,r=Ae();var l=r.queue.dispatch;return r.memoizedState=t,[n,l,!1]}function In(t,n,r,l){return t={tag:t,create:n,inst:r,deps:l,next:null},n=It.updateQueue,n===null&&(n=Au(),It.updateQueue=n),r=n.lastEffect,r===null?n.lastEffect=t.next=t:(l=r.next,r.next=t,t.next=l,n.lastEffect=t),t}function ui(){return Ae().memoizedState}function Bn(t,n,r,l){var f=Pe();It.flags|=t,f.memoizedState=In(1|n,r,{destroy:void 0},l===void 0?null:l)}function Gn(t,n,r,l){var f=Ae();l=l===void 0?null:l;var p=f.memoizedState.inst;un!==null&&l!==null&&b(l,un.memoizedState.deps)?f.memoizedState=In(n,r,p,l):(It.flags|=t,f.memoizedState=In(1|n,r,p,l))}function Xr(t,n){Bn(8390656,8,t,n)}function Ji(t,n){Gn(2048,8,t,n)}function dh(t,n){return Gn(4,2,t,n)}function hh(t,n){return Gn(4,4,t,n)}function ph(t,n){if(typeof n=="function"){t=t();var r=n(t);return function(){typeof r=="function"?r():n(null)}}if(n!=null)return t=t(),n.current=t,function(){n.current=null}}function mh(t,n,r){r=r!=null?r.concat([t]):null,Gn(4,4,ph.bind(null,n,t),r)}function gc(){}function vh(t,n){var r=Ae();n=n===void 0?null:n;var l=r.memoizedState;return n!==null&&b(n,l[1])?l[0]:(r.memoizedState=[t,n],t)}function gh(t,n){var r=Ae();n=n===void 0?null:n;var l=r.memoizedState;if(n!==null&&b(n,l[1]))return l[0];if(l=t(),mr){q(!0);try{t()}finally{q(!1)}}return r.memoizedState=[l,n],l}function _c(t,n,r){return r===void 0||(Wa&1073741824)!==0?t.memoizedState=n:(t.memoizedState=r,t=hp(),It.lanes|=t,ja|=t,r)}function _h(t,n,r,l){return Ui(r,n)?r:ls.current!==null?(t=_c(t,r,l),Ui(t,n)||(kn=!0),t):(Wa&42)===0?(kn=!0,t.memoizedState=r):(t=hp(),It.lanes|=t,ja|=t,n)}function Eh(t,n,r,l,f){var p=fr();gi(p!==0&&8>p?p:8);var O=Rt.T,Y={};Rt.T=Y,Sc(t,!1,n,r);try{var ae=f(),Se=Rt.S;if(Se!==null&&Se(Y,ae),ae!==null&&typeof ae=="object"&&typeof ae.then=="function"){var Ve=je(ae,l);Ls(t,n,Ve,bi(t))}else Ls(t,n,l,bi(t))}catch($e){Ls(t,n,{then:function(){},status:"rejected",reason:$e},bi())}finally{gi(p),Rt.T=O}}function Sh(t){var n=t.memoizedState;if(n!==null)return n;n={memoizedState:Kr,baseState:Kr,baseQueue:null,queue:{pending:null,lanes:0,dispatch:null,lastRenderedReducer:V,lastRenderedState:Kr},next:null};var r={};return n.next={memoizedState:r,baseState:r,baseQueue:null,queue:{pending:null,lanes:0,dispatch:null,lastRenderedReducer:V,lastRenderedState:r},next:null},t.memoizedState=n,t=t.alternate,t!==null&&(t.memoizedState=n),n}function Ec(){return ii(dr)}function xh(){return Ae().memoizedState}function Th(){return Ae().memoizedState}function Q_(t){for(var n=t.return;n!==null;){switch(n.tag){case 24:case 3:var r=bi();t=ye(r);var l=Ce(n,t,r);l!==null&&(fi(l,n,r),tt(l,n,r)),n={cache:Lc()},t.payload=n;return}n=n.return}}function J_(t,n,r){var l=bi();r={lane:l,revertLane:0,action:r,hasEagerState:!1,eagerState:null,next:null},Ho(t)?yh(n,r):(r=Tt(t,n,r,l),r!==null&&(fi(r,t,l),bh(r,n,l)))}function Mh(t,n,r){var l=bi();Ls(t,n,r,l)}function Ls(t,n,r,l){var f={lane:l,revertLane:0,action:r,hasEagerState:!1,eagerState:null,next:null};if(Ho(t))yh(n,f);else{var p=t.alternate;if(t.lanes===0&&(p===null||p.lanes===0)&&(p=n.lastRenderedReducer,p!==null))try{var O=n.lastRenderedState,Y=p(O,r);if(f.hasEagerState=!0,f.eagerState=Y,Ui(Y,O))return Nt(t,n,f,0),mn===null&&Ct(),!1}catch{}finally{}if(r=Tt(t,n,f,l),r!==null)return fi(r,t,l),bh(r,n,l),!0}return!1}function Sc(t,n,r,l){if(l={lane:2,revertLane:Ee(),action:l,hasEagerState:!1,eagerState:null,next:null},Ho(t)){if(n)throw Error(o(479))}else n=Tt(t,r,l,2),n!==null&&fi(n,t,2)}function Ho(t){var n=t.alternate;return t===It||n!==null&&n===It}function yh(t,n){cs=ll=!0;var r=t.pending;r===null?n.next=n:(n.next=r.next,r.next=n),t.pending=n}function bh(t,n,r){if((r&4194176)!==0){var l=n.lanes;l&=t.pendingLanes,r|=l,n.lanes=r,W(t,r)}}function xc(t,n,r,l){n=t.memoizedState,r=r(l,n),r=r==null?n:iu({},n,r),t.memoizedState=r,t.lanes===0&&(t.updateQueue.baseState=r)}function Ah(t,n,r,l,f,p,O){return t=t.stateNode,typeof t.shouldComponentUpdate=="function"?t.shouldComponentUpdate(l,p,O):n.prototype&&n.prototype.isPureReactComponent?!Oe(r,l)||!Oe(f,p):!0}function Rh(t,n,r,l){t=n.state,typeof n.componentWillReceiveProps=="function"&&n.componentWillReceiveProps(r,l),typeof n.UNSAFE_componentWillReceiveProps=="function"&&n.UNSAFE_componentWillReceiveProps(r,l),n.state!==t&&Ru.enqueueReplaceState(n,n.state,null)}function rr(t,n){var r=n;if("ref"in n){r={};for(var l in n)l!=="ref"&&(r[l]=n[l])}if(t=t.defaultProps){r===n&&(r=iu({},r));for(var f in t)r[f]===void 0&&(r[f]=t[f])}return r}function zo(t,n){try{var r=t.onUncaughtError;r(n.value,{componentStack:n.stack})}catch(l){setTimeout(function(){throw l})}}function Ch(t,n,r){try{var l=t.onCaughtError;l(r.value,{componentStack:r.stack,errorBoundary:n.tag===1?n.stateNode:null})}catch(f){setTimeout(function(){throw f})}}function Tc(t,n,r){return r=ye(r),r.tag=3,r.payload={element:null},r.callback=function(){zo(t,n)},r}function Uh(t){return t=ye(t),t.tag=3,t}function Dh(t,n,r,l){var f=r.type.getDerivedStateFromError;if(typeof f=="function"){var p=l.value;t.payload=function(){return f(p)},t.callback=function(){Ch(n,r,l)}}var O=r.stateNode;O!==null&&typeof O.componentDidCatch=="function"&&(t.callback=function(){Ch(n,r,l),typeof f!="function"&&(Ya===null?Ya=new Set([this]):Ya.add(this));var Y=l.stack;this.componentDidCatch(l.value,{componentStack:Y!==null?Y:""})})}function $_(t,n,r,l,f){if(r.flags|=32768,l!==null&&typeof l=="object"&&typeof l.then=="function"){if(n=r.alternate,n!==null&&Ps(n,r,f,!0),r=Vi.current,r!==null){switch(r.tag){case 13:return ca===null?Kc():r.alternate===null&&Nn===0&&(Nn=3),r.flags&=-257,r.flags|=65536,r.lanes=f,l===sl?r.flags|=16384:(n=r.updateQueue,n===null?r.updateQueue=new Set([l]):n.add(l),Jc(t,l,f)),!1;case 22:return r.flags|=65536,l===sl?r.flags|=16384:(n=r.updateQueue,n===null?(n={transitions:null,markerInstances:null,retryQueue:new Set([l])},r.updateQueue=n):(r=n.retryQueue,r===null?n.retryQueue=new Set([l]):r.add(l)),Jc(t,l,f)),!1}throw Error(o(435,r.tag))}return Jc(t,l,f),Kc(),!1}if(qt)return n=Vi.current,n!==null?((n.flags&65536)===0&&(n.flags|=256),n.flags|=65536,n.lanes=f,l!==Eu&&(t=Error(o(422),{cause:l}),_t(fe(t,r)))):(l!==Eu&&(n=Error(o(423),{cause:l}),_t(fe(n,r))),t=t.current.alternate,t.flags|=65536,f&=-f,t.lanes|=f,l=fe(l,r),f=Tc(t.stateNode,l,f),nt(t,f),Nn!==4&&(Nn=2)),!1;var p=Error(o(520),{cause:l});if(p=fe(p,r),Qs===null?Qs=[p]:Qs.push(p),Nn!==4&&(Nn=2),n===null)return!0;l=fe(l,r),r=n;do{switch(r.tag){case 3:return r.flags|=65536,t=f&-f,r.lanes|=t,t=Tc(r.stateNode,l,t),nt(r,t),!1;case 1:if(n=r.type,p=r.stateNode,(r.flags&128)===0&&(typeof n.getDerivedStateFromError=="function"||p!==null&&typeof p.componentDidCatch=="function"&&(Ya===null||!Ya.has(p))))return r.flags|=65536,f&=-f,r.lanes|=f,f=Uh(f),Dh(f,t,r,l),nt(r,f),!1}r=r.return}while(r!==null);return!1}function Jn(t,n,r,l){n.child=t===null?dm(n,null,r,l):pr(n,t.child,r,l)}function wh(t,n,r,l,f){r=r.render;var p=n.ref;if("ref"in l){var O={};for(var Y in l)Y!=="ref"&&(O[Y]=l[Y])}else O=l;return sr(n),l=I(t,n,r,O,p,f),Y=he(),t!==null&&!kn?(Fe(t,n,f),_a(t,n,f)):(qt&&Y&&Me(n),n.flags|=1,Jn(t,n,l,f),n.child)}function Nh(t,n,r,l,f){if(t===null){var p=r.type;return typeof p=="function"&&!$c(p)&&p.defaultProps===void 0&&r.compare===null?(n.tag=15,n.type=p,Lh(t,n,p,l,f)):(t=qo(r.type,null,l,n,n.mode,f),t.ref=n.ref,t.return=n,n.child=t)}if(p=t.child,!Dc(t,f)){var O=p.memoizedProps;if(r=r.compare,r=r!==null?r:Oe,r(O,l)&&t.ref===n.ref)return _a(t,n,f)}return n.flags|=1,t=Fa(p,l),t.ref=n.ref,t.return=n,n.child=t}function Lh(t,n,r,l,f){if(t!==null){var p=t.memoizedProps;if(Oe(p,l)&&t.ref===n.ref)if(kn=!1,n.pendingProps=l=p,Dc(t,f))(t.flags&131072)!==0&&(kn=!0);else return n.lanes=t.lanes,_a(t,n,f)}return Mc(t,n,r,l,f)}function Oh(t,n,r){var l=n.pendingProps,f=l.children,p=(n.stateNode._pendingVisibility&2)!==0,O=t!==null?t.memoizedState:null;if(Os(t,n),l.mode==="hidden"||p){if((n.flags&128)!==0){if(l=O!==null?O.baseLanes|r:r,t!==null){for(f=n.child=t.child,p=0;f!==null;)p=p|f.lanes|f.childLanes,f=f.sibling;n.childLanes=p&~l}else n.childLanes=0,n.child=null;return Ph(t,n,l,r)}if((r&536870912)!==0)n.memoizedState={baseLanes:0,cachePool:null},t!==null&&Xo(n,O!==null?O.cachePool:null),O!==null?Vr(n,O):La(),Ki(n);else return n.lanes=n.childLanes=536870912,Ph(t,n,O!==null?O.baseLanes|r:r,r)}else O!==null?(Xo(n,O.cachePool),Vr(n,O),Kn(),n.memoizedState=null):(t!==null&&Xo(n,null),La(),Kn());return Jn(t,n,f,r),n.child}function Ph(t,n,r,l){var f=Oc();return f=f===null?null:{parent:Ta?Dn._currentValue:Dn._currentValue2,pool:f},n.memoizedState={baseLanes:r,cachePool:f},t!==null&&Xo(n,null),La(),Ki(n),t!==null&&Ps(t,n,l,!0),null}function Os(t,n){var r=n.ref;if(r===null)t!==null&&t.ref!==null&&(n.flags|=2097664);else{if(typeof r!="function"&&typeof r!="object")throw Error(o(284));(t===null||t.ref!==r)&&(n.flags|=2097664)}}function Mc(t,n,r,l,f){return sr(n),r=I(t,n,r,l,void 0,f),l=he(),t!==null&&!kn?(Fe(t,n,f),_a(t,n,f)):(qt&&l&&Me(n),n.flags|=1,Jn(t,n,r,f),n.child)}function Ih(t,n,r,l,f,p){return sr(n),n.updateQueue=null,r=se(n,l,r,f),K(t),l=he(),t!==null&&!kn?(Fe(t,n,p),_a(t,n,p)):(qt&&l&&Me(n),n.flags|=1,Jn(t,n,r,p),n.child)}function Bh(t,n,r,l,f){if(sr(n),n.stateNode===null){var p=Jr,O=r.contextType;typeof O=="object"&&O!==null&&(p=ii(O)),p=new r(l,p),n.memoizedState=p.state!==null&&p.state!==void 0?p.state:null,p.updater=Ru,n.stateNode=p,p._reactInternals=n,p=n.stateNode,p.props=l,p.state=n.memoizedState,p.refs={},st(n),O=r.contextType,p.context=typeof O=="object"&&O!==null?ii(O):Jr,p.state=n.memoizedState,O=r.getDerivedStateFromProps,typeof O=="function"&&(xc(n,r,O,l),p.state=n.memoizedState),typeof r.getDerivedStateFromProps=="function"||typeof p.getSnapshotBeforeUpdate=="function"||typeof p.UNSAFE_componentWillMount!="function"&&typeof p.componentWillMount!="function"||(O=p.state,typeof p.componentWillMount=="function"&&p.componentWillMount(),typeof p.UNSAFE_componentWillMount=="function"&&p.UNSAFE_componentWillMount(),O!==p.state&&Ru.enqueueReplaceState(p,p.state,null),ct(n,l,p,f),Le(),p.state=n.memoizedState),typeof p.componentDidMount=="function"&&(n.flags|=4194308),l=!0}else if(t===null){p=n.stateNode;var Y=n.memoizedProps,ae=rr(r,Y);p.props=ae;var Se=p.context,Ve=r.contextType;O=Jr,typeof Ve=="object"&&Ve!==null&&(O=ii(Ve));var $e=r.getDerivedStateFromProps;Ve=typeof $e=="function"||typeof p.getSnapshotBeforeUpdate=="function",Y=n.pendingProps!==Y,Ve||typeof p.UNSAFE_componentWillReceiveProps!="function"&&typeof p.componentWillReceiveProps!="function"||(Y||Se!==O)&&Rh(n,p,l,O),Xa=!1;var it=n.memoizedState;p.state=it,ct(n,l,p,f),Le(),Se=n.memoizedState,Y||it!==Se||Xa?(typeof $e=="function"&&(xc(n,r,$e,l),Se=n.memoizedState),(ae=Xa||Ah(n,r,ae,l,it,Se,O))?(Ve||typeof p.UNSAFE_componentWillMount!="function"&&typeof p.componentWillMount!="function"||(typeof p.componentWillMount=="function"&&p.componentWillMount(),typeof p.UNSAFE_componentWillMount=="function"&&p.UNSAFE_componentWillMount()),typeof p.componentDidMount=="function"&&(n.flags|=4194308)):(typeof p.componentDidMount=="function"&&(n.flags|=4194308),n.memoizedProps=l,n.memoizedState=Se),p.props=l,p.state=Se,p.context=O,l=ae):(typeof p.componentDidMount=="function"&&(n.flags|=4194308),l=!1)}else{p=n.stateNode,mt(t,n),O=n.memoizedProps,Ve=rr(r,O),p.props=Ve,$e=n.pendingProps,it=p.context,Se=r.contextType,ae=Jr,typeof Se=="object"&&Se!==null&&(ae=ii(Se)),Y=r.getDerivedStateFromProps,(Se=typeof Y=="function"||typeof p.getSnapshotBeforeUpdate=="function")||typeof p.UNSAFE_componentWillReceiveProps!="function"&&typeof p.componentWillReceiveProps!="function"||(O!==$e||it!==ae)&&Rh(n,p,l,ae),Xa=!1,it=n.memoizedState,p.state=it,ct(n,l,p,f),Le();var Ut=n.memoizedState;O!==$e||it!==Ut||Xa||t!==null&&t.dependencies!==null&&Go(t.dependencies)?(typeof Y=="function"&&(xc(n,r,Y,l),Ut=n.memoizedState),(Ve=Xa||Ah(n,r,Ve,l,it,Ut,ae)||t!==null&&t.dependencies!==null&&Go(t.dependencies))?(Se||typeof p.UNSAFE_componentWillUpdate!="function"&&typeof p.componentWillUpdate!="function"||(typeof p.componentWillUpdate=="function"&&p.componentWillUpdate(l,Ut,ae),typeof p.UNSAFE_componentWillUpdate=="function"&&p.UNSAFE_componentWillUpdate(l,Ut,ae)),typeof p.componentDidUpdate=="function"&&(n.flags|=4),typeof p.getSnapshotBeforeUpdate=="function"&&(n.flags|=1024)):(typeof p.componentDidUpdate!="function"||O===t.memoizedProps&&it===t.memoizedState||(n.flags|=4),typeof p.getSnapshotBeforeUpdate!="function"||O===t.memoizedProps&&it===t.memoizedState||(n.flags|=1024),n.memoizedProps=l,n.memoizedState=Ut),p.props=l,p.state=Ut,p.context=ae,l=Ve):(typeof p.componentDidUpdate!="function"||O===t.memoizedProps&&it===t.memoizedState||(n.flags|=4),typeof p.getSnapshotBeforeUpdate!="function"||O===t.memoizedProps&&it===t.memoizedState||(n.flags|=1024),l=!1)}return p=l,Os(t,n),l=(n.flags&128)!==0,p||l?(p=n.stateNode,r=l&&typeof r.getDerivedStateFromError!="function"?null:p.render(),n.flags|=1,t!==null&&l?(n.child=pr(n,t.child,null,f),n.child=pr(n,null,r,f)):Jn(t,n,r,f),n.memoizedState=p.state,t=n.child):t=_a(t,n,f),t}function Fh(t,n,r,l){return Wt(),n.flags|=256,Jn(t,n,r,l),n.child}function yc(t){return{baseLanes:t,cachePool:Wh()}}function bc(t,n,r){return t=t!==null?t.childLanes&~r:0,n&&(t|=Xi),t}function Hh(t,n,r){var l=n.pendingProps,f=!1,p=(n.flags&128)!==0,O;if((O=p)||(O=t!==null&&t.memoizedState===null?!1:(Vn.current&2)!==0),O&&(f=!0,n.flags&=-129),O=(n.flags&32)!==0,n.flags&=-33,t===null){if(qt){if(f?Ii(n):Kn(),qt){var Y=si,ae;(ae=Y)&&(Y=vE(Y,la),Y!==null?(n.memoizedState={dehydrated:Y,treeContext:hr!==null?{id:Ma,overflow:ya}:null,retryLane:536870912},ae=i(18,null,null,0),ae.stateNode=Y,ae.return=n,n.child=ae,di=n,si=null,ae=!0):ae=!1),ae||Ge(n)}if(Y=n.memoizedState,Y!==null&&(Y=Y.dehydrated,Y!==null))return pu(Y)?n.lanes=16:n.lanes=536870912,null;vt(n)}return Y=l.children,l=l.fallback,f?(Kn(),f=n.mode,Y=Rc({mode:"hidden",children:Y},f),l=ur(l,f,r,null),Y.return=n,l.return=n,Y.sibling=l,n.child=Y,f=n.child,f.memoizedState=yc(r),f.childLanes=bc(t,O,r),n.memoizedState=Cu,l):(Ii(n),Ac(n,Y))}if(ae=t.memoizedState,ae!==null&&(Y=ae.dehydrated,Y!==null)){if(p)n.flags&256?(Ii(n),n.flags&=-257,n=Cc(t,n,r)):n.memoizedState!==null?(Kn(),n.child=t.child,n.flags|=128,n=null):(Kn(),f=l.fallback,Y=n.mode,l=Rc({mode:"visible",children:l.children},Y),f=ur(f,Y,r,null),f.flags|=2,l.return=n,f.return=n,l.sibling=f,n.child=l,pr(n,t.child,null,r),l=n.child,l.memoizedState=yc(r),l.childLanes=bc(t,O,r),n.memoizedState=Cu,n=f);else if(Ii(n),pu(Y))O=lE(Y).digest,l=Error(o(419)),l.stack="",l.digest=O,_t({value:l,source:null,stack:null}),n=Cc(t,n,r);else if(kn||Ps(t,n,r,!1),O=(r&t.childLanes)!==0,kn||O){if(O=mn,O!==null){if(l=r&-r,(l&42)!==0)l=1;else switch(l){case 2:l=1;break;case 8:l=4;break;case 32:l=16;break;case 128:case 256:case 512:case 1024:case 2048:case 4096:case 8192:case 16384:case 32768:case 65536:case 131072:case 262144:case 524288:case 1048576:case 2097152:case 4194304:case 8388608:case 16777216:case 33554432:l=64;break;case 268435456:l=134217728;break;default:l=0}if(l=(l&(O.suspendedLanes|r))!==0?0:l,l!==0&&l!==ae.retryLane)throw ae.retryLane=l,Pt(t,l),fi(O,t,l),pm}hu(Y)||Kc(),n=Cc(t,n,r)}else hu(Y)?(n.flags|=128,n.child=t.child,n=f0.bind(null,t),cE(Y,n),n=null):(t=ae.treeContext,Bi&&(si=hE(Y),di=n,qt=!0,ta=null,la=!1,t!==null&&(Hi[zi++]=Ma,Hi[zi++]=ya,Hi[zi++]=hr,Ma=t.id,ya=t.overflow,hr=n)),n=Ac(n,l.children),n.flags|=4096);return n}return f?(Kn(),f=l.fallback,Y=n.mode,ae=t.child,p=ae.sibling,l=Fa(ae,{mode:"hidden",children:l.children}),l.subtreeFlags=ae.subtreeFlags&31457280,p!==null?f=Fa(p,f):(f=ur(f,Y,r,null),f.flags|=2),f.return=n,l.return=n,l.sibling=f,n.child=l,l=f,f=n.child,Y=t.child.memoizedState,Y===null?Y=yc(r):(ae=Y.cachePool,ae!==null?(p=Ta?Dn._currentValue:Dn._currentValue2,ae=ae.parent!==p?{parent:p,pool:p}:ae):ae=Wh(),Y={baseLanes:Y.baseLanes|r,cachePool:ae}),f.memoizedState=Y,f.childLanes=bc(t,O,r),n.memoizedState=Cu,l):(Ii(n),r=t.child,t=r.sibling,r=Fa(r,{mode:"visible",children:l.children}),r.return=n,r.sibling=null,t!==null&&(O=n.deletions,O===null?(n.deletions=[t],n.flags|=16):O.push(t)),n.child=r,n.memoizedState=null,r)}function Ac(t,n){return n=Rc({mode:"visible",children:n},t.mode),n.return=t,t.child=n}function Rc(t,n){return Up(t,n,0,null)}function Cc(t,n,r){return pr(n,t.child,null,r),t=Ac(n,n.pendingProps.children),t.flags|=2,n.memoizedState=null,t}function zh(t,n,r){t.lanes|=n;var l=t.alternate;l!==null&&(l.lanes|=n),wc(t.return,n,r)}function Uc(t,n,r,l,f){var p=t.memoizedState;p===null?t.memoizedState={isBackwards:n,rendering:null,renderingStartTime:0,last:l,tail:r,tailMode:f}:(p.isBackwards=n,p.rendering=null,p.renderingStartTime=0,p.last=l,p.tail=r,p.tailMode=f)}function Gh(t,n,r){var l=n.pendingProps,f=l.revealOrder,p=l.tail;if(Jn(t,n,l.children,r),l=Vn.current,(l&2)!==0)l=l&1|2,n.flags|=128;else{if(t!==null&&(t.flags&128)!==0)e:for(t=n.child;t!==null;){if(t.tag===13)t.memoizedState!==null&&zh(t,r,n);else if(t.tag===19)zh(t,r,n);else if(t.child!==null){t.child.return=t,t=t.child;continue}if(t===n)break e;for(;t.sibling===null;){if(t.return===null||t.return===n)break e;t=t.return}t.sibling.return=t.return,t=t.sibling}l&=1}switch(T(Vn,l),f){case"forwards":for(r=n.child,f=null;r!==null;)t=r.alternate,t!==null&&Qi(t)===null&&(f=r),r=r.sibling;r=f,r===null?(f=n.child,n.child=null):(f=r.sibling,r.sibling=null),Uc(n,!1,f,r,p);break;case"backwards":for(r=null,f=n.child,n.child=null;f!==null;){if(t=f.alternate,t!==null&&Qi(t)===null){n.child=f;break}t=f.sibling,f.sibling=r,r=f,f=t}Uc(n,!0,r,null,p);break;case"together":Uc(n,!1,null,null,void 0);break;default:n.memoizedState=null}return n.child}function _a(t,n,r){if(t!==null&&(n.dependencies=t.dependencies),ja|=n.lanes,(r&n.childLanes)===0)if(t!==null){if(Ps(t,n,r,!1),(r&n.childLanes)===0)return null}else return null;if(t!==null&&n.child!==t.child)throw Error(o(153));if(n.child!==null){for(t=n.child,r=Fa(t,t.pendingProps),n.child=r,r.return=n;t.sibling!==null;)t=t.sibling,r=r.sibling=Fa(t,t.pendingProps),r.return=n;r.sibling=null}return n.child}function Dc(t,n){return(t.lanes&n)!==0?!0:(t=t.dependencies,!!(t!==null&&Go(t)))}function e0(t,n,r){switch(n.tag){case 3:we(n,n.stateNode.containerInfo),Oa(n,Dn,t.memoizedState.cache),Wt();break;case 27:case 5:ce(n);break;case 4:we(n,n.stateNode.containerInfo);break;case 10:Oa(n,n.type,n.memoizedProps.value);break;case 13:var l=n.memoizedState;if(l!==null)return l.dehydrated!==null?(Ii(n),n.flags|=128,null):(r&n.child.childLanes)!==0?Hh(t,n,r):(Ii(n),t=_a(t,n,r),t!==null?t.sibling:null);Ii(n);break;case 19:var f=(t.flags&128)!==0;if(l=(r&n.childLanes)!==0,l||(Ps(t,n,r,!1),l=(r&n.childLanes)!==0),f){if(l)return Gh(t,n,r);n.flags|=128}if(f=n.memoizedState,f!==null&&(f.rendering=null,f.tail=null,f.lastEffect=null),T(Vn,Vn.current),l)break;return null;case 22:case 23:return n.lanes=0,Oh(t,n,r);case 24:Oa(n,Dn,t.memoizedState.cache)}return _a(t,n,r)}function Vh(t,n,r){if(t!==null)if(t.memoizedProps!==n.pendingProps)kn=!0;else{if(!Dc(t,r)&&(n.flags&128)===0)return kn=!1,e0(t,n,r);kn=(t.flags&131072)!==0}else kn=!1,qt&&(n.flags&1048576)!==0&&_e(n,nl,n.index);switch(n.lanes=0,n.tag){case 16:e:{t=n.pendingProps;var l=n.elementType,f=l._init;if(l=f(l._payload),n.type=l,typeof l=="function")$c(l)?(t=rr(l,t),n.tag=1,n=Bh(null,n,l,t,r)):(n.tag=0,n=Mc(null,n,l,t,r));else{if(l!=null){if(f=l.$$typeof,f===ru){n.tag=11,n=wh(null,n,l,t,r);break e}else if(f===lu){n.tag=14,n=Nh(null,n,l,t,r);break e}}throw n=u(l)||l,Error(o(306,n,""))}}return n;case 0:return Mc(t,n,n.type,n.pendingProps,r);case 1:return l=n.type,f=rr(l,n.pendingProps),Bh(t,n,l,f,r);case 3:e:{if(we(n,n.stateNode.containerInfo),t===null)throw Error(o(387));var p=n.pendingProps;f=n.memoizedState,l=f.element,mt(t,n),ct(n,p,null,r);var O=n.memoizedState;if(p=O.cache,Oa(n,Dn,p),p!==f.cache&&Nc(n,[Dn],r,!0),Le(),p=O.element,Bi&&f.isDehydrated)if(f={element:p,isDehydrated:!1,cache:O.cache},n.updateQueue.baseState=f,n.memoizedState=f,n.flags&256){n=Fh(t,n,p,r);break e}else if(p!==l){l=fe(Error(o(424)),n),_t(l),n=Fh(t,n,p,r);break e}else for(Bi&&(si=dE(n.stateNode.containerInfo),di=n,qt=!0,ta=null,la=!0),r=dm(n,null,p,r),n.child=r;r;)r.flags=r.flags&-3|4096,r=r.sibling;else{if(Wt(),p===l){n=_a(t,n,r);break e}Jn(t,n,p,r)}n=n.child}return n;case 26:if(Fi)return Os(t,n),t===null?(r=nm(n.type,null,n.pendingProps,null))?n.memoizedState=r:qt||(n.stateNode=CE(n.type,n.pendingProps,Va.current,n)):n.memoizedState=nm(n.type,t.memoizedProps,n.pendingProps,t.memoizedState),null;case 27:if(ri)return ce(n),t===null&&ri&&qt&&(l=n.stateNode=lm(n.type,n.pendingProps,Va.current,$n.current,!1),di=n,la=!0,si=$p(l)),l=n.pendingProps.children,t!==null||qt?Jn(t,n,l,r):n.child=pr(n,null,l,r),Os(t,n),n.child;case 5:return t===null&&qt&&(bE(n.type,n.pendingProps,$n.current),(f=l=si)&&(l=pE(l,n.type,n.pendingProps,la),l!==null?(n.stateNode=l,di=n,si=$p(l),la=!1,f=!0):f=!1),f||Ge(n)),ce(n),f=n.type,p=n.pendingProps,O=t!==null?t.memoizedProps:null,l=p.children,Qo(f,p)?l=null:O!==null&&Qo(f,O)&&(n.flags|=32),n.memoizedState!==null&&(f=I(t,n,me,null,null,r),Ta?dr._currentValue=f:dr._currentValue2=f),Os(t,n),Jn(t,n,l,r),n.child;case 6:return t===null&&qt&&(AE(n.pendingProps,$n.current),(t=r=si)&&(r=mE(r,n.pendingProps,la),r!==null?(n.stateNode=r,di=n,si=null,t=!0):t=!1),t||Ge(n)),null;case 13:return Hh(t,n,r);case 4:return we(n,n.stateNode.containerInfo),l=n.pendingProps,t===null?n.child=pr(n,null,l,r):Jn(t,n,l,r),n.child;case 11:return wh(t,n,n.type,n.pendingProps,r);case 7:return Jn(t,n,n.pendingProps,r),n.child;case 8:return Jn(t,n,n.pendingProps.children,r),n.child;case 12:return Jn(t,n,n.pendingProps.children,r),n.child;case 10:return l=n.pendingProps,Oa(n,n.type,l.value),Jn(t,n,l.children,r),n.child;case 9:return f=n.type._context,l=n.pendingProps.children,sr(n),f=ii(f),l=l(f),n.flags|=1,Jn(t,n,l,r),n.child;case 14:return Nh(t,n,n.type,n.pendingProps,r);case 15:return Lh(t,n,n.type,n.pendingProps,r);case 19:return Gh(t,n,r);case 22:return Oh(t,n,r);case 24:return sr(n),l=ii(Dn),t===null?(f=Oc(),f===null&&(f=mn,p=Lc(),f.pooledCache=p,p.refCount++,p!==null&&(f.pooledCacheLanes|=r),f=p),n.memoizedState={parent:l,cache:f},st(n),Oa(n,Dn,f)):((t.lanes&r)!==0&&(mt(t,n),ct(n,null,null,r),Le()),f=t.memoizedState,p=n.memoizedState,f.parent!==l?(f={parent:l,cache:l},n.memoizedState=f,n.lanes===0&&(n.memoizedState=n.updateQueue.baseState=f),Oa(n,Dn,l)):(l=p.cache,Oa(n,Dn,l),l!==f.cache&&Nc(n,[Dn],r,!0))),Jn(t,n,n.pendingProps.children,r),n.child;case 29:throw n.pendingProps}throw Error(o(156,n.tag))}function Oa(t,n,r){Ta?(T(ul,n._currentValue),n._currentValue=r):(T(ul,n._currentValue2),n._currentValue2=r)}function Ea(t){var n=ul.current;Ta?t._currentValue=n:t._currentValue2=n,v(ul)}function wc(t,n,r){for(;t!==null;){var l=t.alternate;if((t.childLanes&n)!==n?(t.childLanes|=n,l!==null&&(l.childLanes|=n)):l!==null&&(l.childLanes&n)!==n&&(l.childLanes|=n),t===r)break;t=t.return}}function Nc(t,n,r,l){var f=t.child;for(f!==null&&(f.return=t);f!==null;){var p=f.dependencies;if(p!==null){var O=f.child;p=p.firstContext;e:for(;p!==null;){var Y=p;p=f;for(var ae=0;ae<n.length;ae++)if(Y.context===n[ae]){p.lanes|=r,Y=p.alternate,Y!==null&&(Y.lanes|=r),wc(p.return,r,t),l||(O=null);break e}p=Y.next}}else if(f.tag===18){if(O=f.return,O===null)throw Error(o(341));O.lanes|=r,p=O.alternate,p!==null&&(p.lanes|=r),wc(O,r,t),O=null}else O=f.child;if(O!==null)O.return=f;else for(O=f;O!==null;){if(O===t){O=null;break}if(f=O.sibling,f!==null){f.return=O.return,O=f;break}O=O.return}f=O}}function Ps(t,n,r,l){t=null;for(var f=n,p=!1;f!==null;){if(!p){if((f.flags&524288)!==0)p=!0;else if((f.flags&262144)!==0)break}if(f.tag===10){var O=f.alternate;if(O===null)throw Error(o(387));if(O=O.memoizedProps,O!==null){var Y=f.type;Ui(f.pendingProps.value,O.value)||(t!==null?t.push(Y):t=[Y])}}else if(f===il.current){if(O=f.alternate,O===null)throw Error(o(387));O.memoizedState.memoizedState!==f.memoizedState.memoizedState&&(t!==null?t.push(dr):t=[dr])}f=f.return}t!==null&&Nc(n,t,r,l),n.flags|=262144}function Go(t){for(t=t.firstContext;t!==null;){var n=t.context;if(!Ui(Ta?n._currentValue:n._currentValue2,t.memoizedValue))return!0;t=t.next}return!1}function sr(t){_r=t,ba=null,t=t.dependencies,t!==null&&(t.firstContext=null)}function ii(t){return Xh(_r,t)}function Vo(t,n){return _r===null&&sr(t),Xh(t,n)}function Xh(t,n){var r=Ta?n._currentValue:n._currentValue2;if(n={context:n,memoizedValue:r,next:null},ba===null){if(t===null)throw Error(o(308));ba=n,t.dependencies={lanes:0,firstContext:n},t.flags|=524288}else ba=ba.next=n;return r}function Lc(){return{controller:new kE,data:new Map,refCount:0}}function Is(t){t.refCount--,t.refCount===0&&jE(YE,function(){t.controller.abort()})}function Oc(){var t=Er.current;return t!==null?t:mn.pooledCache}function Xo(t,n){n===null?T(Er,Er.current):T(Er,n.pool)}function Wh(){var t=Oc();return t===null?null:{parent:Ta?Dn._currentValue:Dn._currentValue2,pool:t}}function Ti(t){t.flags|=4}function kh(t,n){if(t!==null&&t.child===n.child)return!1;if((n.flags&16)!==0)return!0;for(t=n.child;t!==null;){if((t.flags&13878)!==0||(t.subtreeFlags&13878)!==0)return!0;t=t.sibling}return!1}function Pc(t,n,r,l){if(ai)for(r=n.child;r!==null;){if(r.tag===5||r.tag===6)fu(t,r.stateNode);else if(!(r.tag===4||ri&&r.tag===27)&&r.child!==null){r.child.return=r,r=r.child;continue}if(r===n)break;for(;r.sibling===null;){if(r.return===null||r.return===n)return;r=r.return}r.sibling.return=r.return,r=r.sibling}else if(Ga)for(var f=n.child;f!==null;){if(f.tag===5){var p=f.stateNode;r&&l&&(p=Kp(p,f.type,f.memoizedProps)),fu(t,p)}else if(f.tag===6)p=f.stateNode,r&&l&&(p=Qp(p,f.memoizedProps)),fu(t,p);else if(f.tag!==4){if(f.tag===22&&f.memoizedState!==null)p=f.child,p!==null&&(p.return=f),Pc(t,f,!0,!0);else if(f.child!==null){f.child.return=f,f=f.child;continue}}if(f===n)break;for(;f.sibling===null;){if(f.return===null||f.return===n)return;f=f.return}f.sibling.return=f.return,f=f.sibling}}function jh(t,n,r,l){if(Ga)for(var f=n.child;f!==null;){if(f.tag===5){var p=f.stateNode;r&&l&&(p=Kp(p,f.type,f.memoizedProps)),qp(t,p)}else if(f.tag===6)p=f.stateNode,r&&l&&(p=Qp(p,f.memoizedProps)),qp(t,p);else if(f.tag!==4){if(f.tag===22&&f.memoizedState!==null)p=f.child,p!==null&&(p.return=f),jh(t,f,!(f.memoizedProps!==null&&f.memoizedProps.mode==="manual"),!0);else if(f.child!==null){f.child.return=f,f=f.child;continue}}if(f===n)break;for(;f.sibling===null;){if(f.return===null||f.return===n)return;f=f.return}f.sibling.return=f.return,f=f.sibling}}function Yh(t,n){if(Ga&&kh(t,n)){t=n.stateNode;var r=t.containerInfo,l=Yp();jh(l,n,!1,!1),t.pendingChildren=l,Ti(n),oE(r,l)}}function Ic(t,n,r,l){if(ai)t.memoizedProps!==l&&Ti(n);else if(Ga){var f=t.stateNode,p=t.memoizedProps;if((t=kh(t,n))||p!==l){var O=$n.current;p=sE(f,r,p,l,!t,null),p===f?n.stateNode=f:(Gp(p,r,l,O)&&Ti(n),n.stateNode=p,t?Pc(p,n,!1,!1):Ti(n))}else n.stateNode=f}}function Bc(t,n,r){if(O0(n,r)){if(t.flags|=16777216,!Wp(n,r))if(_p())t.flags|=8192;else throw ss=sl,bu}else t.flags&=-16777217}function qh(t,n){if(DE(n)){if(t.flags|=16777216,!om(n))if(_p())t.flags|=8192;else throw ss=sl,bu}else t.flags&=-16777217}function Wo(t,n){n!==null&&(t.flags|=4),t.flags&16384&&(n=t.tag!==22?x():536870912,t.lanes|=n,hs|=n)}function Bs(t,n){if(!qt)switch(t.tailMode){case"hidden":n=t.tail;for(var r=null;n!==null;)n.alternate!==null&&(r=n),n=n.sibling;r===null?t.tail=null:r.sibling=null;break;case"collapsed":r=t.tail;for(var l=null;r!==null;)r.alternate!==null&&(l=r),r=r.sibling;l===null?n||t.tail===null?t.tail=null:t.tail.sibling=null:l.sibling=null}}function bn(t){var n=t.alternate!==null&&t.alternate.child===t.child,r=0,l=0;if(n)for(var f=t.child;f!==null;)r|=f.lanes|f.childLanes,l|=f.subtreeFlags&31457280,l|=f.flags&31457280,f.return=t,f=f.sibling;else for(f=t.child;f!==null;)r|=f.lanes|f.childLanes,l|=f.subtreeFlags,l|=f.flags,f.return=t,f=f.sibling;return t.subtreeFlags|=l,t.childLanes=r,n}function t0(t,n,r){var l=n.pendingProps;switch(Ne(n),n.tag){case 16:case 15:case 0:case 11:case 7:case 8:case 12:case 9:case 14:return bn(n),null;case 1:return bn(n),null;case 3:return r=n.stateNode,l=null,t!==null&&(l=t.memoizedState.cache),n.memoizedState.cache!==l&&(n.flags|=2048),Ea(Dn),gt(),r.pendingContext&&(r.context=r.pendingContext,r.pendingContext=null),(t===null||t.child===null)&&(at(n)?Ti(n):t===null||t.memoizedState.isDehydrated&&(n.flags&256)===0||(n.flags|=1024,ta!==null&&(qc(ta),ta=null))),Yh(t,n),bn(n),null;case 26:if(Fi){r=n.type;var f=n.memoizedState;return t===null?(Ti(n),f!==null?(bn(n),qh(n,f)):(bn(n),Bc(n,r,l))):f?f!==t.memoizedState?(Ti(n),bn(n),qh(n,f)):(bn(n),n.flags&=-16777217):(ai?t.memoizedProps!==l&&Ti(n):Ic(t,n,r,l),bn(n),Bc(n,r,l)),null}case 27:if(ri){if(xe(n),r=Va.current,f=n.type,t!==null&&n.stateNode!=null)ai?t.memoizedProps!==l&&Ti(n):Ic(t,n,f,l);else{if(!l){if(n.stateNode===null)throw Error(o(166));return bn(n),null}t=$n.current,at(n)?St(n,t):(t=lm(f,l,r,t,!0),n.stateNode=t,Ti(n))}return bn(n),null}case 5:if(xe(n),r=n.type,t!==null&&n.stateNode!=null)Ic(t,n,r,l);else{if(!l){if(n.stateNode===null)throw Error(o(166));return bn(n),null}t=$n.current,at(n)?St(n,t):(f=R0(r,l,Va.current,t,n),Pc(f,n,!1,!1),n.stateNode=f,Gp(f,r,l,t)&&Ti(n))}return bn(n),Bc(n,n.type,n.pendingProps),null;case 6:if(t&&n.stateNode!=null)r=t.memoizedProps,ai?r!==l&&Ti(n):Ga&&(r!==l?(n.stateNode=Vp(l,Va.current,$n.current,n),Ti(n)):n.stateNode=t.stateNode);else{if(typeof l!="string"&&n.stateNode===null)throw Error(o(166));if(t=Va.current,r=$n.current,at(n)){if(!Bi)throw Error(o(176));if(t=n.stateNode,r=n.memoizedProps,l=null,f=di,f!==null)switch(f.tag){case 27:case 5:l=f.memoizedProps}_E(t,r,n,l)||Ge(n)}else n.stateNode=Vp(l,t,r,n)}return bn(n),null;case 13:if(l=n.memoizedState,t===null||t.memoizedState!==null&&t.memoizedState.dehydrated!==null){if(f=at(n),l!==null&&l.dehydrated!==null){if(t===null){if(!f)throw Error(o(318));if(!Bi)throw Error(o(344));if(f=n.memoizedState,f=f!==null?f.dehydrated:null,!f)throw Error(o(317));EE(f,n)}else Wt(),(n.flags&128)===0&&(n.memoizedState=null),n.flags|=4;bn(n),f=!1}else ta!==null&&(qc(ta),ta=null),f=!0;if(!f)return n.flags&256?(vt(n),n):(vt(n),null)}if(vt(n),(n.flags&128)!==0)return n.lanes=r,n;if(r=l!==null,t=t!==null&&t.memoizedState!==null,r){l=n.child,f=null,l.alternate!==null&&l.alternate.memoizedState!==null&&l.alternate.memoizedState.cachePool!==null&&(f=l.alternate.memoizedState.cachePool.pool);var p=null;l.memoizedState!==null&&l.memoizedState.cachePool!==null&&(p=l.memoizedState.cachePool.pool),p!==f&&(l.flags|=2048)}return r!==t&&r&&(n.child.flags|=8192),Wo(n,n.updateQueue),bn(n),null;case 4:return gt(),Yh(t,n),t===null&&D0(n.stateNode.containerInfo),bn(n),null;case 10:return Ea(n.type),bn(n),null;case 19:if(v(Vn),f=n.memoizedState,f===null)return bn(n),null;if(l=(n.flags&128)!==0,p=f.rendering,p===null)if(l)Bs(f,!1);else{if(Nn!==0||t!==null&&(t.flags&128)!==0)for(t=n.child;t!==null;){if(p=Qi(t),p!==null){for(n.flags|=128,Bs(f,!1),t=p.updateQueue,n.updateQueue=t,Wo(n,t),n.subtreeFlags=0,t=r,r=n.child;r!==null;)Cp(r,t),r=r.sibling;return T(Vn,Vn.current&1|2),n.child}t=t.sibling}f.tail!==null&&ea()>Js&&(n.flags|=128,l=!0,Bs(f,!1),n.lanes=4194304)}else{if(!l)if(t=Qi(p),t!==null){if(n.flags|=128,l=!0,t=t.updateQueue,n.updateQueue=t,Wo(n,t),Bs(f,!0),f.tail===null&&f.tailMode==="hidden"&&!p.alternate&&!qt)return bn(n),null}else 2*ea()-f.renderingStartTime>Js&&r!==536870912&&(n.flags|=128,l=!0,Bs(f,!1),n.lanes=4194304);f.isBackwards?(p.sibling=n.child,n.child=p):(t=f.last,t!==null?t.sibling=p:n.child=p,f.last=p)}return f.tail!==null?(n=f.tail,f.rendering=n,f.tail=n.sibling,f.renderingStartTime=ea(),n.sibling=null,t=Vn.current,T(Vn,l?t&1|2:t&1),n):(bn(n),null);case 22:case 23:return vt(n),Pi(),l=n.memoizedState!==null,t!==null?t.memoizedState!==null!==l&&(n.flags|=8192):l&&(n.flags|=8192),l?(r&536870912)!==0&&(n.flags&128)===0&&(bn(n),n.subtreeFlags&6&&(n.flags|=8192)):bn(n),r=n.updateQueue,r!==null&&Wo(n,r.retryQueue),r=null,t!==null&&t.memoizedState!==null&&t.memoizedState.cachePool!==null&&(r=t.memoizedState.cachePool.pool),l=null,n.memoizedState!==null&&n.memoizedState.cachePool!==null&&(l=n.memoizedState.cachePool.pool),l!==r&&(n.flags|=2048),t!==null&&v(Er),null;case 24:return r=null,t!==null&&(r=t.memoizedState.cache),n.memoizedState.cache!==r&&(n.flags|=2048),Ea(Dn),bn(n),null;case 25:return null}throw Error(o(156,n.tag))}function n0(t,n){switch(Ne(n),n.tag){case 1:return t=n.flags,t&65536?(n.flags=t&-65537|128,n):null;case 3:return Ea(Dn),gt(),t=n.flags,(t&65536)!==0&&(t&128)===0?(n.flags=t&-65537|128,n):null;case 26:case 27:case 5:return xe(n),null;case 13:if(vt(n),t=n.memoizedState,t!==null&&t.dehydrated!==null){if(n.alternate===null)throw Error(o(340));Wt()}return t=n.flags,t&65536?(n.flags=t&-65537|128,n):null;case 19:return v(Vn),null;case 4:return gt(),null;case 10:return Ea(n.type),null;case 22:case 23:return vt(n),Pi(),t!==null&&v(Er),t=n.flags,t&65536?(n.flags=t&-65537|128,n):null;case 24:return Ea(Dn),null;case 25:return null;default:return null}}function Zh(t,n){switch(Ne(n),n.tag){case 3:Ea(Dn),gt();break;case 26:case 27:case 5:xe(n);break;case 4:gt();break;case 13:vt(n);break;case 19:v(Vn);break;case 10:Ea(n.type);break;case 22:case 23:vt(n),Pi(),t!==null&&v(Er);break;case 24:Ea(Dn)}}function Fs(t,n){try{var r=n.updateQueue,l=r!==null?r.lastEffect:null;if(l!==null){var f=l.next;r=f;do{if((r.tag&t)===t){l=void 0;var p=r.create,O=r.inst;l=p(),O.destroy=l}r=r.next}while(r!==f)}}catch(Y){on(n,n.return,Y)}}function Pa(t,n,r){try{var l=n.updateQueue,f=l!==null?l.lastEffect:null;if(f!==null){var p=f.next;l=p;do{if((l.tag&t)===t){var O=l.inst,Y=O.destroy;if(Y!==void 0){O.destroy=void 0,f=n;var ae=r;try{Y()}catch(Se){on(f,ae,Se)}}}l=l.next}while(l!==p)}}catch(Se){on(n,n.return,Se)}}function Kh(t){var n=t.updateQueue;if(n!==null){var r=t.stateNode;try{de(n,r)}catch(l){on(t,t.return,l)}}}function Qh(t,n,r){r.props=rr(t.type,t.memoizedProps),r.state=t.memoizedState;try{r.componentWillUnmount()}catch(l){on(t,n,l)}}function or(t,n){try{var r=t.ref;if(r!==null){var l=t.stateNode;switch(t.tag){case 26:case 27:case 5:var f=Gs(l);break;default:f=l}typeof r=="function"?t.refCleanup=r(f):r.current=f}}catch(p){on(t,n,p)}}function Mi(t,n){var r=t.ref,l=t.refCleanup;if(r!==null)if(typeof l=="function")try{l()}catch(f){on(t,n,f)}finally{t.refCleanup=null,t=t.alternate,t!=null&&(t.refCleanup=null)}else if(typeof r=="function")try{r(null)}catch(f){on(t,n,f)}else r.current=null}function Jh(t){var n=t.type,r=t.memoizedProps,l=t.stateNode;try{Z0(l,n,r,t)}catch(f){on(t,t.return,f)}}function $h(t,n,r){try{K0(t.stateNode,t.type,r,n,t)}catch(l){on(t,t.return,l)}}function ep(t){return t.tag===5||t.tag===3||(Fi?t.tag===26:!1)||(ri?t.tag===27:!1)||t.tag===4}function Fc(t){e:for(;;){for(;t.sibling===null;){if(t.return===null||ep(t.return))return null;t=t.return}for(t.sibling.return=t.return,t=t.sibling;t.tag!==5&&t.tag!==6&&(!ri||t.tag!==27)&&t.tag!==18;){if(t.flags&2||t.child===null||t.tag===4)continue e;t.child.return=t,t=t.child}if(!(t.flags&2))return t.stateNode}}function Hc(t,n,r){var l=t.tag;if(l===5||l===6)t=t.stateNode,n?J0(r,t,n):Y0(r,t);else if(!(l===4||ri&&l===27)&&(t=t.child,t!==null))for(Hc(t,n,r),t=t.sibling;t!==null;)Hc(t,n,r),t=t.sibling}function ko(t,n,r){var l=t.tag;if(l===5||l===6)t=t.stateNode,n?Q0(r,t,n):j0(r,t);else if(!(l===4||ri&&l===27)&&(t=t.child,t!==null))for(ko(t,n,r),t=t.sibling;t!==null;)ko(t,n,r),t=t.sibling}function tp(t,n,r){t=t.containerInfo;try{Zp(t,r)}catch(l){on(n,n.return,l)}}function i0(t,n){for(b0(t.containerInfo),jn=n;jn!==null;)if(t=jn,n=t.child,(t.subtreeFlags&1028)!==0&&n!==null)n.return=t,jn=n;else for(;jn!==null;){t=jn;var r=t.alternate;switch(n=t.flags,t.tag){case 0:break;case 11:case 15:break;case 1:if((n&1024)!==0&&r!==null){n=void 0;var l=t,f=r.memoizedProps;r=r.memoizedState;var p=l.stateNode;try{var O=rr(l.type,f,l.elementType===l.type);n=p.getSnapshotBeforeUpdate(O,r),p.__reactInternalSnapshotBeforeUpdate=n}catch(Y){on(l,l.return,Y)}}break;case 3:(n&1024)!==0&&ai&&rE(t.stateNode.containerInfo);break;case 5:case 26:case 27:case 6:case 4:case 17:break;default:if((n&1024)!==0)throw Error(o(163))}if(n=t.sibling,n!==null){n.return=t.return,jn=n;break}jn=t.return}return O=gm,gm=!1,O}function np(t,n,r){var l=r.flags;switch(r.tag){case 0:case 11:case 15:Sa(t,r),l&4&&Fs(5,r);break;case 1:if(Sa(t,r),l&4)if(t=r.stateNode,n===null)try{t.componentDidMount()}catch(Y){on(r,r.return,Y)}else{var f=rr(r.type,n.memoizedProps);n=n.memoizedState;try{t.componentDidUpdate(f,n,t.__reactInternalSnapshotBeforeUpdate)}catch(Y){on(r,r.return,Y)}}l&64&&Kh(r),l&512&&or(r,r.return);break;case 3:if(Sa(t,r),l&64&&(l=r.updateQueue,l!==null)){if(t=null,r.child!==null)switch(r.child.tag){case 27:case 5:t=Gs(r.child.stateNode);break;case 1:t=r.child.stateNode}try{de(l,t)}catch(Y){on(r,r.return,Y)}}break;case 26:if(Fi){Sa(t,r),l&512&&or(r,r.return);break}case 27:case 5:Sa(t,r),n===null&&l&4&&Jh(r),l&512&&or(r,r.return);break;case 12:Sa(t,r);break;case 13:Sa(t,r),l&4&&ap(t,r);break;case 22:if(f=r.memoizedState!==null||Aa,!f){n=n!==null&&n.memoizedState!==null||wn;var p=Aa,O=wn;Aa=f,(wn=n)&&!O?Ia(t,r,(r.subtreeFlags&8772)!==0):Sa(t,r),Aa=p,wn=O}l&512&&(r.memoizedProps.mode==="manual"?or(r,r.return):Mi(r,r.return));break;default:Sa(t,r)}}function ip(t){var n=t.alternate;n!==null&&(t.alternate=null,ip(n)),t.child=null,t.deletions=null,t.sibling=null,t.tag===5&&(n=t.stateNode,n!==null&&L0(n)),t.stateNode=null,t.return=null,t.dependencies=null,t.memoizedProps=null,t.memoizedState=null,t.pendingProps=null,t.stateNode=null,t.updateQueue=null}function $i(t,n,r){for(r=r.child;r!==null;)zc(t,n,r),r=r.sibling}function zc(t,n,r){if(Ci&&typeof Ci.onCommitFiberUnmount=="function")try{Ci.onCommitFiberUnmount(Ws,r)}catch{}switch(r.tag){case 26:if(Fi){wn||Mi(r,n),$i(t,n,r),r.memoizedState?am(r.memoizedState):r.stateNode&&sm(r.stateNode);break}case 27:if(ri){wn||Mi(r,n);var l=Hn,f=Di;Hn=r.stateNode,$i(t,n,r),OE(r.stateNode),Hn=l,Di=f;break}case 5:wn||Mi(r,n);case 6:if(ai){if(l=Hn,f=Di,Hn=null,$i(t,n,r),Hn=l,Di=f,Hn!==null)if(Di)try{eE(Hn,r.stateNode)}catch(p){on(r,n,p)}else try{$0(Hn,r.stateNode)}catch(p){on(r,n,p)}}else $i(t,n,r);break;case 18:ai&&Hn!==null&&(Di?yE(Hn,r.stateNode):ME(Hn,r.stateNode));break;case 4:ai?(l=Hn,f=Di,Hn=r.stateNode.containerInfo,Di=!0,$i(t,n,r),Hn=l,Di=f):(Ga&&tp(r.stateNode,r,Yp()),$i(t,n,r));break;case 0:case 11:case 14:case 15:wn||Pa(2,r,n),wn||Pa(4,r,n),$i(t,n,r);break;case 1:wn||(Mi(r,n),l=r.stateNode,typeof l.componentWillUnmount=="function"&&Qh(r,n,l)),$i(t,n,r);break;case 21:$i(t,n,r);break;case 22:wn||Mi(r,n),wn=(l=wn)||r.memoizedState!==null,$i(t,n,r),wn=l;break;default:$i(t,n,r)}}function ap(t,n){if(Bi&&n.memoizedState===null&&(t=n.alternate,t!==null&&(t=t.memoizedState,t!==null&&(t=t.dehydrated,t!==null))))try{TE(t)}catch(r){on(n,n.return,r)}}function a0(t){switch(t.tag){case 13:case 19:var n=t.stateNode;return n===null&&(n=t.stateNode=new vm),n;case 22:return t=t.stateNode,n=t._retryCache,n===null&&(n=t._retryCache=new vm),n;default:throw Error(o(435,t.tag))}}function Gc(t,n){var r=a0(t);n.forEach(function(l){var f=d0.bind(null,t,l);r.has(l)||(r.add(l),l.then(f,f))})}function vi(t,n){var r=n.deletions;if(r!==null)for(var l=0;l<r.length;l++){var f=r[l],p=t,O=n;if(ai){var Y=O;e:for(;Y!==null;){switch(Y.tag){case 27:case 5:Hn=Y.stateNode,Di=!1;break e;case 3:Hn=Y.stateNode.containerInfo,Di=!0;break e;case 4:Hn=Y.stateNode.containerInfo,Di=!0;break e}Y=Y.return}if(Hn===null)throw Error(o(160));zc(p,O,f),Hn=null,Di=!1}else zc(p,O,f);p=f.alternate,p!==null&&(p.return=null),f.return=null}if(n.subtreeFlags&13878)for(n=n.child;n!==null;)rp(n,t),n=n.sibling}function rp(t,n){var r=t.alternate,l=t.flags;switch(t.tag){case 0:case 11:case 14:case 15:vi(n,t),yi(t),l&4&&(Pa(3,t,t.return),Fs(3,t),Pa(5,t,t.return));break;case 1:vi(n,t),yi(t),l&512&&(wn||r===null||Mi(r,r.return)),l&64&&Aa&&(t=t.updateQueue,t!==null&&(l=t.callbacks,l!==null&&(r=t.shared.hiddenCallbacks,t.shared.hiddenCallbacks=r===null?l:r.concat(l))));break;case 26:if(Fi){var f=na;vi(n,t),yi(t),l&512&&(wn||r===null||Mi(r,r.return)),l&4&&(l=r!==null?r.memoizedState:null,n=t.memoizedState,r===null?n===null?t.stateNode===null?t.stateNode=RE(f,t.type,t.memoizedProps,t):rm(f,t.type,t.stateNode):t.stateNode=im(f,n,t.memoizedProps):l!==n?(l===null?r.stateNode!==null&&sm(r.stateNode):am(l),n===null?rm(f,t.type,t.stateNode):im(f,n,t.memoizedProps)):n===null&&t.stateNode!==null&&$h(t,t.memoizedProps,r.memoizedProps));break}case 27:if(ri&&l&4&&t.alternate===null){f=t.stateNode;var p=t.memoizedProps;try{NE(f),LE(t.type,p,f,t)}catch(Ve){on(t,t.return,Ve)}}case 5:if(vi(n,t),yi(t),l&512&&(wn||r===null||Mi(r,r.return)),ai){if(t.flags&32){n=t.stateNode;try{jp(n)}catch(Ve){on(t,t.return,Ve)}}l&4&&t.stateNode!=null&&(n=t.memoizedProps,$h(t,n,r!==null?r.memoizedProps:n)),l&1024&&(Uu=!0)}break;case 6:if(vi(n,t),yi(t),l&4&&ai){if(t.stateNode===null)throw Error(o(162));l=t.memoizedProps,r=r!==null?r.memoizedProps:l,n=t.stateNode;try{q0(n,r,l)}catch(Ve){on(t,t.return,Ve)}}break;case 3:if(Fi?(UE(),f=na,na=mu(n.containerInfo),vi(n,t),na=f):vi(n,t),yi(t),l&4){if(ai&&Bi&&r!==null&&r.memoizedState.isDehydrated)try{xE(n.containerInfo)}catch(Ve){on(t,t.return,Ve)}if(Ga){l=n.containerInfo,r=n.pendingChildren;try{Zp(l,r)}catch(Ve){on(t,t.return,Ve)}}}Uu&&(Uu=!1,sp(t));break;case 4:Fi?(r=na,na=mu(t.stateNode.containerInfo),vi(n,t),yi(t),na=r):(vi(n,t),yi(t)),l&4&&Ga&&tp(t.stateNode,t,t.stateNode.pendingChildren);break;case 12:vi(n,t),yi(t);break;case 13:vi(n,t),yi(t),t.child.flags&8192&&t.memoizedState!==null!=(r!==null&&r.memoizedState!==null)&&(Lu=ea()),l&4&&(l=t.updateQueue,l!==null&&(t.updateQueue=null,Gc(t,l)));break;case 22:l&512&&(wn||r===null||Mi(r,r.return)),f=t.memoizedState!==null;var O=r!==null&&r.memoizedState!==null,Y=Aa,ae=wn;if(Aa=Y||f,wn=ae||O,vi(n,t),wn=ae,Aa=Y,yi(t),n=t.stateNode,n._current=t,n._visibility&=-3,n._visibility|=n._pendingVisibility&2,l&8192&&(n._visibility=f?n._visibility&-2:n._visibility|1,f&&(n=Aa||wn,r===null||O||n||Wr(t)),ai&&(t.memoizedProps===null||t.memoizedProps.mode!=="manual"))){e:if(r=null,ai)for(n=t;;){if(n.tag===5||Fi&&n.tag===26||ri&&n.tag===27){if(r===null){O=r=n;try{p=O.stateNode,f?tE(p):iE(O.stateNode,O.memoizedProps)}catch(Ve){on(O,O.return,Ve)}}}else if(n.tag===6){if(r===null){O=n;try{var Se=O.stateNode;f?nE(Se):aE(Se,O.memoizedProps)}catch(Ve){on(O,O.return,Ve)}}}else if((n.tag!==22&&n.tag!==23||n.memoizedState===null||n===t)&&n.child!==null){n.child.return=n,n=n.child;continue}if(n===t)break e;for(;n.sibling===null;){if(n.return===null||n.return===t)break e;r===n&&(r=null),n=n.return}r===n&&(r=null),n.sibling.return=n.return,n=n.sibling}}l&4&&(l=t.updateQueue,l!==null&&(r=l.retryQueue,r!==null&&(l.retryQueue=null,Gc(t,r))));break;case 19:vi(n,t),yi(t),l&4&&(l=t.updateQueue,l!==null&&(t.updateQueue=null,Gc(t,l)));break;case 21:break;default:vi(n,t),yi(t)}}function yi(t){var n=t.flags;if(n&2){try{if(ai&&(!ri||t.tag!==27)){e:{for(var r=t.return;r!==null;){if(ep(r)){var l=r;break e}r=r.return}throw Error(o(160))}switch(l.tag){case 27:if(ri){var f=l.stateNode,p=Fc(t);ko(t,p,f);break}case 5:var O=l.stateNode;l.flags&32&&(jp(O),l.flags&=-33);var Y=Fc(t);ko(t,Y,O);break;case 3:case 4:var ae=l.stateNode.containerInfo,Se=Fc(t);Hc(t,Se,ae);break;default:throw Error(o(161))}}}catch(Ve){on(t,t.return,Ve)}t.flags&=-3}n&4096&&(t.flags&=-4097)}function sp(t){if(t.subtreeFlags&1024)for(t=t.child;t!==null;){var n=t;sp(n),n.tag===5&&n.flags&1024&&B0(n.stateNode),t=t.sibling}}function Sa(t,n){if(n.subtreeFlags&8772)for(n=n.child;n!==null;)np(t,n.alternate,n),n=n.sibling}function Wr(t){for(t=t.child;t!==null;){var n=t;switch(n.tag){case 0:case 11:case 14:case 15:Pa(4,n,n.return),Wr(n);break;case 1:Mi(n,n.return);var r=n.stateNode;typeof r.componentWillUnmount=="function"&&Qh(n,n.return,r),Wr(n);break;case 26:case 27:case 5:Mi(n,n.return),Wr(n);break;case 22:Mi(n,n.return),n.memoizedState===null&&Wr(n);break;default:Wr(n)}t=t.sibling}}function Ia(t,n,r){for(r=r&&(n.subtreeFlags&8772)!==0,n=n.child;n!==null;){var l=n.alternate,f=t,p=n,O=p.flags;switch(p.tag){case 0:case 11:case 15:Ia(f,p,r),Fs(4,p);break;case 1:if(Ia(f,p,r),l=p,f=l.stateNode,typeof f.componentDidMount=="function")try{f.componentDidMount()}catch(Se){on(l,l.return,Se)}if(l=p,f=l.updateQueue,f!==null){var Y=l.stateNode;try{var ae=f.shared.hiddenCallbacks;if(ae!==null)for(f.shared.hiddenCallbacks=null,f=0;f<ae.length;f++)ee(ae[f],Y)}catch(Se){on(l,l.return,Se)}}r&&O&64&&Kh(p),or(p,p.return);break;case 26:case 27:case 5:Ia(f,p,r),r&&l===null&&O&4&&Jh(p),or(p,p.return);break;case 12:Ia(f,p,r);break;case 13:Ia(f,p,r),r&&O&4&&ap(f,p);break;case 22:p.memoizedState===null&&Ia(f,p,r),or(p,p.return);break;default:Ia(f,p,r)}n=n.sibling}}function Vc(t,n){var r=null;t!==null&&t.memoizedState!==null&&t.memoizedState.cachePool!==null&&(r=t.memoizedState.cachePool.pool),t=null,n.memoizedState!==null&&n.memoizedState.cachePool!==null&&(t=n.memoizedState.cachePool.pool),t!==r&&(t!=null&&t.refCount++,r!=null&&Is(r))}function Xc(t,n){t=null,n.alternate!==null&&(t=n.alternate.memoizedState.cache),n=n.memoizedState.cache,n!==t&&(n.refCount++,t!=null&&Is(t))}function Ba(t,n,r,l){if(n.subtreeFlags&10256)for(n=n.child;n!==null;)op(t,n,r,l),n=n.sibling}function op(t,n,r,l){var f=n.flags;switch(n.tag){case 0:case 11:case 15:Ba(t,n,r,l),f&2048&&Fs(9,n);break;case 3:Ba(t,n,r,l),f&2048&&(t=null,n.alternate!==null&&(t=n.alternate.memoizedState.cache),n=n.memoizedState.cache,n!==t&&(n.refCount++,t!=null&&Is(t)));break;case 12:if(f&2048){Ba(t,n,r,l),t=n.stateNode;try{var p=n.memoizedProps,O=p.id,Y=p.onPostCommit;typeof Y=="function"&&Y(O,n.alternate===null?"mount":"update",t.passiveEffectDuration,-0)}catch(ae){on(n,n.return,ae)}}else Ba(t,n,r,l);break;case 23:break;case 22:p=n.stateNode,n.memoizedState!==null?p._visibility&4?Ba(t,n,r,l):Hs(t,n):p._visibility&4?Ba(t,n,r,l):(p._visibility|=4,kr(t,n,r,l,(n.subtreeFlags&10256)!==0)),f&2048&&Vc(n.alternate,n);break;case 24:Ba(t,n,r,l),f&2048&&Xc(n.alternate,n);break;default:Ba(t,n,r,l)}}function kr(t,n,r,l,f){for(f=f&&(n.subtreeFlags&10256)!==0,n=n.child;n!==null;){var p=t,O=n,Y=r,ae=l,Se=O.flags;switch(O.tag){case 0:case 11:case 15:kr(p,O,Y,ae,f),Fs(8,O);break;case 23:break;case 22:var Ve=O.stateNode;O.memoizedState!==null?Ve._visibility&4?kr(p,O,Y,ae,f):Hs(p,O):(Ve._visibility|=4,kr(p,O,Y,ae,f)),f&&Se&2048&&Vc(O.alternate,O);break;case 24:kr(p,O,Y,ae,f),f&&Se&2048&&Xc(O.alternate,O);break;default:kr(p,O,Y,ae,f)}n=n.sibling}}function Hs(t,n){if(n.subtreeFlags&10256)for(n=n.child;n!==null;){var r=t,l=n,f=l.flags;switch(l.tag){case 22:Hs(r,l),f&2048&&Vc(l.alternate,l);break;case 24:Hs(r,l),f&2048&&Xc(l.alternate,l);break;default:Hs(r,l)}n=n.sibling}}function lr(t){if(t.subtreeFlags&fs)for(t=t.child;t!==null;)lp(t),t=t.sibling}function lp(t){switch(t.tag){case 26:lr(t),t.flags&fs&&(t.memoizedState!==null?wE(na,t.memoizedState,t.memoizedProps):kp(t.type,t.memoizedProps));break;case 5:lr(t),t.flags&fs&&kp(t.type,t.memoizedProps);break;case 3:case 4:if(Fi){var n=na;na=mu(t.stateNode.containerInfo),lr(t),na=n}else lr(t);break;case 22:t.memoizedState===null&&(n=t.alternate,n!==null&&n.memoizedState!==null?(n=fs,fs=16777216,lr(t),fs=n):lr(t));break;default:lr(t)}}function cp(t){var n=t.alternate;if(n!==null&&(t=n.child,t!==null)){n.child=null;do n=t.sibling,t.sibling=null,t=n;while(t!==null)}}function zs(t){var n=t.deletions;if((t.flags&16)!==0){if(n!==null)for(var r=0;r<n.length;r++){var l=n[r];jn=l,fp(l,t)}cp(t)}if(t.subtreeFlags&10256)for(t=t.child;t!==null;)up(t),t=t.sibling}function up(t){switch(t.tag){case 0:case 11:case 15:zs(t),t.flags&2048&&Pa(9,t,t.return);break;case 3:zs(t);break;case 12:zs(t);break;case 22:var n=t.stateNode;t.memoizedState!==null&&n._visibility&4&&(t.return===null||t.return.tag!==13)?(n._visibility&=-5,jo(t)):zs(t);break;default:zs(t)}}function jo(t){var n=t.deletions;if((t.flags&16)!==0){if(n!==null)for(var r=0;r<n.length;r++){var l=n[r];jn=l,fp(l,t)}cp(t)}for(t=t.child;t!==null;){switch(n=t,n.tag){case 0:case 11:case 15:Pa(8,n,n.return),jo(n);break;case 22:r=n.stateNode,r._visibility&4&&(r._visibility&=-5,jo(n));break;default:jo(n)}t=t.sibling}}function fp(t,n){for(;jn!==null;){var r=jn;switch(r.tag){case 0:case 11:case 15:Pa(8,r,n);break;case 23:case 22:if(r.memoizedState!==null&&r.memoizedState.cachePool!==null){var l=r.memoizedState.cachePool.pool;l!=null&&l.refCount++}break;case 24:Is(r.memoizedState.cache)}if(l=r.child,l!==null)l.return=r,jn=l;else e:for(r=t;jn!==null;){l=jn;var f=l.sibling,p=l.return;if(ip(l),l===r){jn=null;break e}if(f!==null){f.return=p,jn=f;break e}jn=p}}}function Wc(t){var n=Xp(t);if(n!=null){if(typeof n.memoizedProps["data-testname"]!="string")throw Error(o(364));return n}if(t=z0(t),t===null)throw Error(o(362));return t.stateNode.current}function kc(t,n){var r=t.tag;switch(n.$$typeof){case fl:if(t.type===n.value)return!0;break;case dl:e:{for(n=n.value,t=[t,0],r=0;r<t.length;){var l=t[r++],f=l.tag,p=t[r++],O=n[p];if(f!==5&&f!==26&&f!==27||!Xs(l)){for(;O!=null&&kc(l,O);)p++,O=n[p];if(p===n.length){n=!0;break e}else for(l=l.child;l!==null;)t.push(l,p),l=l.sibling}}n=!1}return n;case hl:if((r===5||r===26||r===27)&&X0(t.stateNode,n.value))return!0;break;case ml:if((r===5||r===6||r===26||r===27)&&(t=V0(t),t!==null&&0<=t.indexOf(n.value)))return!0;break;case pl:if((r===5||r===26||r===27)&&(t=t.memoizedProps["data-testname"],typeof t=="string"&&t.toLowerCase()===n.value.toLowerCase()))return!0;break;default:throw Error(o(365))}return!1}function jc(t){switch(t.$$typeof){case fl:return"<"+(u(t.value)||"Unknown")+">";case dl:return":has("+(jc(t)||"")+")";case hl:return'[role="'+t.value+'"]';case ml:return'"'+t.value+'"';case pl:return'[data-testname="'+t.value+'"]';default:throw Error(o(365))}}function dp(t,n){var r=[];t=[t,0];for(var l=0;l<t.length;){var f=t[l++],p=f.tag,O=t[l++],Y=n[O];if(p!==5&&p!==26&&p!==27||!Xs(f)){for(;Y!=null&&kc(f,Y);)O++,Y=n[O];if(O===n.length)r.push(f);else for(f=f.child;f!==null;)t.push(f,O),f=f.sibling}}return r}function Yc(t,n){if(!Vs)throw Error(o(363));t=Wc(t),t=dp(t,n),n=[],t=Array.from(t);for(var r=0;r<t.length;){var l=t[r++],f=l.tag;if(f===5||f===26||f===27)Xs(l)||n.push(l.stateNode);else for(l=l.child;l!==null;)t.push(l),l=l.sibling}return n}function bi(){if((fn&2)!==0&&jt!==0)return jt&-jt;if(Rt.T!==null){var t=as;return t!==0?t:Ee()}return w0()}function hp(){Xi===0&&(Xi=(jt&536870912)===0||qt?P():536870912);var t=Vi.current;return t!==null&&(t.flags|=32),Xi}function fi(t,n,r){(t===mn&&vn===2||t.cancelPendingCommit!==null)&&(jr(t,0),xa(t,jt,Xi,!1)),B(t,r),((fn&2)===0||t!==mn)&&(t===mn&&((fn&2)===0&&(Sr|=r),Nn===4&&xa(t,jt,Xi,!1)),bt(t))}function pp(t,n,r){if((fn&6)!==0)throw Error(o(327));var l=!r&&(n&60)===0&&(n&t.expiredLanes)===0||N(t,n),f=l?o0(t,n):Qc(t,n,!0),p=l;do{if(f===0){ds&&!l&&xa(t,n,0,!1);break}else if(f===6)xa(t,n,0,!Ra);else{if(r=t.current.alternate,p&&!r0(r)){f=Qc(t,n,!1),p=!1;continue}if(f===2){if(p=n,t.errorRecoveryDisabledLanes&p)var O=0;else O=t.pendingLanes&-536870913,O=O!==0?O:O&536870912?536870912:0;if(O!==0){n=O;e:{var Y=t;f=Qs;var ae=Bi&&Y.current.memoizedState.isDehydrated;if(ae&&(jr(Y,O).flags|=256),O=Qc(Y,O,!1),O!==2){if(Du&&!ae){Y.errorRecoveryDisabledLanes|=p,Sr|=p,f=4;break e}p=fa,fa=f,p!==null&&qc(p)}f=O}if(p=!1,f!==2)continue}}if(f===1){jr(t,0),xa(t,n,0,!0);break}e:{switch(l=t,f){case 0:case 1:throw Error(o(345));case 4:if((n&4194176)===n){xa(l,n,Xi,!Ra);break e}break;case 2:fa=null;break;case 3:case 5:break;default:throw Error(o(329))}if(l.finishedWork=r,l.finishedLanes=n,(n&62914560)===n&&(p=Lu+300-ea(),10<p)){if(xa(l,n,Xi,!Ra),L(l,0)!==0)break e;l.timeoutHandle=C0(mp.bind(null,l,r,fa,vl,Nu,n,Xi,Sr,hs,Ra,2,-0,0),p);break e}mp(l,r,fa,vl,Nu,n,Xi,Sr,hs,Ra,0,-0,0)}}break}while(!0);bt(t)}function qc(t){fa===null?fa=t:fa.push.apply(fa,t)}function mp(t,n,r,l,f,p,O,Y,ae,Se,Ve,$e,it){var Ut=n.subtreeFlags;if((Ut&8192||(Ut&16785408)===16785408)&&(P0(),lp(n),n=I0(),n!==null)){t.cancelPendingCommit=n(yp.bind(null,t,r,l,f,O,Y,ae,1,$e,it)),xa(t,p,O,!Se);return}yp(t,r,l,f,O,Y,ae,Ve,$e,it)}function r0(t){for(var n=t;;){var r=n.tag;if((r===0||r===11||r===15)&&n.flags&16384&&(r=n.updateQueue,r!==null&&(r=r.stores,r!==null)))for(var l=0;l<r.length;l++){var f=r[l],p=f.getSnapshot;f=f.value;try{if(!Ui(p(),f))return!1}catch{return!1}}if(r=n.child,n.subtreeFlags&16384&&r!==null)r.return=n,n=r;else{if(n===t)break;for(;n.sibling===null;){if(n.return===null||n.return===t)return!0;n=n.return}n.sibling.return=n.return,n=n.sibling}}return!0}function xa(t,n,r,l){n&=~wu,n&=~Sr,t.suspendedLanes|=n,t.pingedLanes&=~n,l&&(t.warmLanes|=n),l=t.expirationTimes;for(var f=n;0<f;){var p=31-Ri(f),O=1<<p;l[p]=-1,f&=~O}r!==0&&j(t,r,n)}function vp(){return(fn&6)===0?(Ft(0),!1):!0}function Zc(){if(zt!==null){if(vn===0)var t=zt.return;else t=zt,ba=_r=null,Ue(t),os=null,qs=0,t=zt;for(;t!==null;)Zh(t.alternate,t),t=t.return;zt=null}}function jr(t,n){t.finishedWork=null,t.finishedLanes=0;var r=t.timeoutHandle;r!==du&&(t.timeoutHandle=du,U0(r)),r=t.cancelPendingCommit,r!==null&&(t.cancelPendingCommit=null,r()),Zc(),mn=t,zt=r=Fa(t.current,null),jt=n,vn=0,wi=null,Ra=!1,ds=N(t,n),Du=!1,hs=Xi=wu=Sr=ja=Nn=0,fa=Qs=null,Nu=!1,(n&8)!==0&&(n|=n&32);var l=t.entangledLanes;if(l!==0)for(t=t.entanglements,l&=n;0<l;){var f=31-Ri(l),p=1<<f;n|=t[f],l&=~p}return Ca=n,Ct(),r}function gp(t,n){It=null,Rt.H=ua,n===Ys?(n=ke(),vn=3):n===bu?(n=ke(),vn=4):vn=n===pm?8:n!==null&&typeof n=="object"&&typeof n.then=="function"?6:1,wi=n,zt===null&&(Nn=1,zo(t,fe(n,t.current)))}function _p(){var t=Vi.current;return t===null?!0:(jt&4194176)===jt?ca===null:(jt&62914560)===jt||(jt&536870912)!==0?t===ca:!1}function Ep(){var t=Rt.H;return Rt.H=ua,t===null?ua:t}function Sp(){var t=Rt.A;return Rt.A=qE,t}function Kc(){Nn=4,Ra||(jt&4194176)!==jt&&Vi.current!==null||(ds=!0),(ja&134217727)===0&&(Sr&134217727)===0||mn===null||xa(mn,jt,Xi,!1)}function Qc(t,n,r){var l=fn;fn|=2;var f=Ep(),p=Sp();(mn!==t||jt!==n)&&(vl=null,jr(t,n)),n=!1;var O=Nn;e:do try{if(vn!==0&&zt!==null){var Y=zt,ae=wi;switch(vn){case 8:Zc(),O=6;break e;case 3:case 2:case 6:Vi.current===null&&(n=!0);var Se=vn;if(vn=0,wi=null,Yr(t,Y,ae,Se),r&&ds){O=0;break e}break;default:Se=vn,vn=0,wi=null,Yr(t,Y,ae,Se)}}s0(),O=Nn;break}catch(Ve){gp(t,Ve)}while(!0);return n&&t.shellSuspendCounter++,ba=_r=null,fn=l,Rt.H=f,Rt.A=p,zt===null&&(mn=null,jt=0,Ct()),O}function s0(){for(;zt!==null;)xp(zt)}function o0(t,n){var r=fn;fn|=2;var l=Ep(),f=Sp();mn!==t||jt!==n?(vl=null,Js=ea()+500,jr(t,n)):ds=N(t,n);e:do try{if(vn!==0&&zt!==null){n=zt;var p=wi;t:switch(vn){case 1:vn=0,wi=null,Yr(t,n,p,1);break;case 2:if(Qe(p)){vn=0,wi=null,Tp(n);break}n=function(){vn===2&&mn===t&&(vn=7),bt(t)},p.then(n,n);break e;case 3:vn=7;break e;case 4:vn=5;break e;case 7:Qe(p)?(vn=0,wi=null,Tp(n)):(vn=0,wi=null,Yr(t,n,p,7));break;case 5:var O=null;switch(zt.tag){case 26:O=zt.memoizedState;case 5:case 27:var Y=zt,ae=Y.type,Se=Y.pendingProps;if(O?om(O):Wp(ae,Se)){vn=0,wi=null;var Ve=Y.sibling;if(Ve!==null)zt=Ve;else{var $e=Y.return;$e!==null?(zt=$e,Yo($e)):zt=null}break t}}vn=0,wi=null,Yr(t,n,p,5);break;case 6:vn=0,wi=null,Yr(t,n,p,6);break;case 8:Zc(),Nn=6;break e;default:throw Error(o(462))}}l0();break}catch(it){gp(t,it)}while(!0);return ba=_r=null,Rt.H=l,Rt.A=f,fn=r,zt!==null?0:(mn=null,jt=0,Ct(),Nn)}function l0(){for(;zt!==null&&!BE();)xp(zt)}function xp(t){var n=Vh(t.alternate,t,Ca);t.memoizedProps=t.pendingProps,n===null?Yo(t):zt=n}function Tp(t){var n=t,r=n.alternate;switch(n.tag){case 15:case 0:n=Ih(r,n,n.pendingProps,n.type,void 0,jt);break;case 11:n=Ih(r,n,n.pendingProps,n.type.render,n.ref,jt);break;case 5:Ue(n);default:Zh(r,n),n=zt=Cp(n,Ca),n=Vh(r,n,Ca)}t.memoizedProps=t.pendingProps,n===null?Yo(t):zt=n}function Yr(t,n,r,l){ba=_r=null,Ue(n),os=null,qs=0;var f=n.return;try{if($_(t,f,n,r,jt)){Nn=1,zo(t,fe(r,t.current)),zt=null;return}}catch(p){if(f!==null)throw zt=f,p;Nn=1,zo(t,fe(r,t.current)),zt=null;return}n.flags&32768?(qt||l===1?t=!0:ds||(jt&536870912)!==0?t=!1:(Ra=t=!0,(l===2||l===3||l===6)&&(l=Vi.current,l!==null&&l.tag===13&&(l.flags|=16384))),Mp(n,t)):Yo(n)}function Yo(t){var n=t;do{if((n.flags&32768)!==0){Mp(n,Ra);return}t=n.return;var r=t0(n.alternate,n,Ca);if(r!==null){zt=r;return}if(n=n.sibling,n!==null){zt=n;return}zt=n=t}while(n!==null);Nn===0&&(Nn=5)}function Mp(t,n){do{var r=n0(t.alternate,t);if(r!==null){r.flags&=32767,zt=r;return}if(r=t.return,r!==null&&(r.flags|=32768,r.subtreeFlags=0,r.deletions=null),!n&&(t=t.sibling,t!==null)){zt=t;return}zt=t=r}while(t!==null);Nn=6,zt=null}function yp(t,n,r,l,f,p,O,Y,ae,Se){var Ve=Rt.T,$e=fr();try{gi(2),Rt.T=null,c0(t,n,r,l,$e,f,p,O,Y,ae,Se)}finally{Rt.T=Ve,gi($e)}}function c0(t,n,r,l,f,p,O,Y){do cr();while(xr!==null);if((fn&6)!==0)throw Error(o(327));var ae=t.finishedWork;if(l=t.finishedLanes,ae===null)return null;if(t.finishedWork=null,t.finishedLanes=0,ae===t.current)throw Error(o(177));t.callbackNode=null,t.callbackPriority=0,t.cancelPendingCommit=null;var Se=ae.lanes|ae.childLanes;if(Se|=Su,Z(t,l,Se,p,O,Y),t===mn&&(zt=mn=null,jt=0),(ae.subtreeFlags&10256)===0&&(ae.flags&10256)===0||gl||(gl=!0,Ou=Se,Pu=r,h0(_u,function(){return cr(),null})),r=(ae.flags&15990)!==0,(ae.subtreeFlags&15990)!==0||r?(r=Rt.T,Rt.T=null,p=fr(),gi(2),O=fn,fn|=4,i0(t,ae),rp(ae,t),A0(t.containerInfo),t.current=ae,np(t,ae.alternate,ae),FE(),fn=O,gi(p),Rt.T=r):t.current=ae,gl?(gl=!1,xr=t,$s=l):bp(t,Se),Se=t.pendingLanes,Se===0&&(Ya=null),G(ae.stateNode),bt(t),n!==null)for(f=t.onRecoverableError,ae=0;ae<n.length;ae++)Se=n[ae],f(Se.value,{componentStack:Se.stack});return($s&3)!==0&&cr(),Se=t.pendingLanes,(l&4194218)!==0&&(Se&42)!==0?t===Iu?eo++:(eo=0,Iu=t):eo=0,Ft(0),null}function bp(t,n){(t.pooledCacheLanes&=n)===0&&(n=t.pooledCache,n!=null&&(t.pooledCache=null,Is(n)))}function cr(){if(xr!==null){var t=xr,n=Ou;Ou=0;var r=k($s),l=32>r?32:r;r=Rt.T;var f=fr();try{if(gi(l),Rt.T=null,xr===null)var p=!1;else{l=Pu,Pu=null;var O=xr,Y=$s;if(xr=null,$s=0,(fn&6)!==0)throw Error(o(331));var ae=fn;if(fn|=4,up(O.current),op(O,O.current,Y,l),fn=ae,Ft(0,!1),Ci&&typeof Ci.onPostCommitFiberRoot=="function")try{Ci.onPostCommitFiberRoot(Ws,O)}catch{}p=!0}return p}finally{gi(f),Rt.T=r,bp(t,n)}}return!1}function Ap(t,n,r){n=fe(r,n),n=Tc(t.stateNode,n,2),t=Ce(t,n,2),t!==null&&(B(t,2),bt(t))}function on(t,n,r){if(t.tag===3)Ap(t,t,r);else for(;n!==null;){if(n.tag===3){Ap(n,t,r);break}else if(n.tag===1){var l=n.stateNode;if(typeof n.type.getDerivedStateFromError=="function"||typeof l.componentDidCatch=="function"&&(Ya===null||!Ya.has(l))){t=fe(r,t),r=Uh(2),l=Ce(n,r,2),l!==null&&(Dh(r,l,n,t),B(l,2),bt(l));break}}n=n.return}}function Jc(t,n,r){var l=t.pingCache;if(l===null){l=t.pingCache=new ZE;var f=new Set;l.set(n,f)}else f=l.get(n),f===void 0&&(f=new Set,l.set(n,f));f.has(r)||(Du=!0,f.add(r),t=u0.bind(null,t,n,r),n.then(t,t))}function u0(t,n,r){var l=t.pingCache;l!==null&&l.delete(n),t.pingedLanes|=t.suspendedLanes&r,t.warmLanes&=~r,mn===t&&(jt&r)===r&&(Nn===4||Nn===3&&(jt&62914560)===jt&&300>ea()-Lu?(fn&2)===0&&jr(t,0):wu|=r,hs===jt&&(hs=0)),bt(t)}function Rp(t,n){n===0&&(n=x()),t=Pt(t,n),t!==null&&(B(t,n),bt(t))}function f0(t){var n=t.memoizedState,r=0;n!==null&&(r=n.retryLane),Rp(t,r)}function d0(t,n){var r=0;switch(t.tag){case 13:var l=t.stateNode,f=t.memoizedState;f!==null&&(r=f.retryLane);break;case 19:l=t.stateNode;break;case 22:l=t.stateNode._retryCache;break;default:throw Error(o(314))}l!==null&&l.delete(n),Rp(t,r)}function h0(t,n){return el(t,n)}function p0(t,n,r,l){this.tag=t,this.key=r,this.sibling=this.child=this.return=this.stateNode=this.type=this.elementType=null,this.index=0,this.refCleanup=this.ref=null,this.pendingProps=n,this.dependencies=this.memoizedState=this.updateQueue=this.memoizedProps=null,this.mode=l,this.subtreeFlags=this.flags=0,this.deletions=null,this.childLanes=this.lanes=0,this.alternate=null}function $c(t){return t=t.prototype,!(!t||!t.isReactComponent)}function Fa(t,n){var r=t.alternate;return r===null?(r=i(t.tag,n,t.key,t.mode),r.elementType=t.elementType,r.type=t.type,r.stateNode=t.stateNode,r.alternate=t,t.alternate=r):(r.pendingProps=n,r.type=t.type,r.flags=0,r.subtreeFlags=0,r.deletions=null),r.flags=t.flags&31457280,r.childLanes=t.childLanes,r.lanes=t.lanes,r.child=t.child,r.memoizedProps=t.memoizedProps,r.memoizedState=t.memoizedState,r.updateQueue=t.updateQueue,n=t.dependencies,r.dependencies=n===null?null:{lanes:n.lanes,firstContext:n.firstContext},r.sibling=t.sibling,r.index=t.index,r.ref=t.ref,r.refCleanup=t.refCleanup,r}function Cp(t,n){t.flags&=31457282;var r=t.alternate;return r===null?(t.childLanes=0,t.lanes=n,t.child=null,t.subtreeFlags=0,t.memoizedProps=null,t.memoizedState=null,t.updateQueue=null,t.dependencies=null,t.stateNode=null):(t.childLanes=r.childLanes,t.lanes=r.lanes,t.child=r.child,t.subtreeFlags=0,t.deletions=null,t.memoizedProps=r.memoizedProps,t.memoizedState=r.memoizedState,t.updateQueue=r.updateQueue,t.type=r.type,n=r.dependencies,t.dependencies=n===null?null:{lanes:n.lanes,firstContext:n.firstContext}),t}function qo(t,n,r,l,f,p){var O=0;if(l=t,typeof t=="function")$c(t)&&(O=1);else if(typeof t=="string")O=Fi&&ri?tm(t,r,$n.current)?26:cm(t)?27:5:Fi?tm(t,r,$n.current)?26:5:ri&&cm(t)?27:5;else e:switch(t){case Zr:return ur(r.children,f,p,n);case Pp:O=8,f|=24;break;case au:return t=i(12,r,n,f|2),t.elementType=au,t.lanes=p,t;case su:return t=i(13,r,n,f),t.elementType=su,t.lanes=p,t;case ou:return t=i(19,r,n,f),t.elementType=ou,t.lanes=p,t;case Bp:return Up(r,f,p,n);default:if(typeof t=="object"&&t!==null)switch(t.$$typeof){case _0:case Ha:O=10;break e;case Ip:O=9;break e;case ru:O=11;break e;case lu:O=14;break e;case za:O=16,l=null;break e}O=29,r=Error(o(130,t===null?"null":typeof t,"")),l=null}return n=i(O,r,n,f),n.elementType=t,n.type=l,n.lanes=p,n}function ur(t,n,r,l){return t=i(7,t,l,n),t.lanes=r,t}function Up(t,n,r,l){t=i(22,t,l,n),t.elementType=Bp,t.lanes=r;var f={_visibility:1,_pendingVisibility:1,_pendingMarkers:null,_retryCache:null,_transitions:null,_current:null,detach:function(){var p=f._current;if(p===null)throw Error(o(456));if((f._pendingVisibility&2)===0){var O=Pt(p,2);O!==null&&(f._pendingVisibility|=2,fi(O,p,2))}},attach:function(){var p=f._current;if(p===null)throw Error(o(456));if((f._pendingVisibility&2)!==0){var O=Pt(p,2);O!==null&&(f._pendingVisibility&=-3,fi(O,p,2))}}};return t.stateNode=f,t}function eu(t,n,r){return t=i(6,t,null,n),t.lanes=r,t}function tu(t,n,r){return n=i(4,t.children!==null?t.children:[],t.key,n),n.lanes=r,n.stateNode={containerInfo:t.containerInfo,pendingChildren:null,implementation:t.implementation},n}function m0(t,n,r,l,f,p,O,Y){this.tag=1,this.containerInfo=t,this.finishedWork=this.pingCache=this.current=this.pendingChildren=null,this.timeoutHandle=du,this.callbackNode=this.next=this.pendingContext=this.context=this.cancelPendingCommit=null,this.callbackPriority=0,this.expirationTimes=y(-1),this.entangledLanes=this.shellSuspendCounter=this.errorRecoveryDisabledLanes=this.finishedLanes=this.expiredLanes=this.warmLanes=this.pingedLanes=this.suspendedLanes=this.pendingLanes=0,this.entanglements=y(0),this.hiddenUpdates=y(null),this.identifierPrefix=l,this.onUncaughtError=f,this.onCaughtError=p,this.onRecoverableError=O,this.pooledCache=null,this.pooledCacheLanes=0,this.formState=Y,this.incompleteTransitions=new Map}function Dp(t,n,r,l,f,p,O,Y,ae,Se,Ve,$e){return t=new m0(t,n,r,O,Y,ae,Se,$e),n=1,p===!0&&(n|=24),p=i(3,null,null,n),t.current=p,p.stateNode=t,n=Lc(),n.refCount++,t.pooledCache=n,n.refCount++,p.memoizedState={element:l,isDehydrated:r,cache:n},st(p),t}function wp(t){return t?(t=Jr,t):Jr}function Np(t){var n=t._reactInternals;if(n===void 0)throw typeof t.render=="function"?Error(o(188)):(t=Object.keys(t).join(","),Error(o(268,t)));return t=M(n),t=t!==null?R(t):null,t===null?null:Gs(t.stateNode)}function Lp(t,n,r,l,f,p){f=wp(f),l.context===null?l.context=f:l.pendingContext=f,l=ye(n),l.payload={element:r},p=p===void 0?null:p,p!==null&&(l.callback=p),r=Ce(t,l,n),r!==null&&(fi(r,t,n),tt(r,t,n))}function Op(t,n){if(t=t.memoizedState,t!==null&&t.dehydrated!==null){var r=t.retryLane;t.retryLane=r!==0&&r<n?r:n}}function nu(t,n){Op(t,n),(t=t.alternate)&&Op(t,n)}var Ht={},v0=Ed(),Ai=r_(),iu=Object.assign,g0=Symbol.for("react.element"),Zo=Symbol.for("react.transitional.element"),qr=Symbol.for("react.portal"),Zr=Symbol.for("react.fragment"),Pp=Symbol.for("react.strict_mode"),au=Symbol.for("react.profiler"),_0=Symbol.for("react.provider"),Ip=Symbol.for("react.consumer"),Ha=Symbol.for("react.context"),ru=Symbol.for("react.forward_ref"),su=Symbol.for("react.suspense"),ou=Symbol.for("react.suspense_list"),lu=Symbol.for("react.memo"),za=Symbol.for("react.lazy"),Bp=Symbol.for("react.offscreen"),E0=Symbol.for("react.memo_cache_sentinel"),Fp=Symbol.iterator,S0=Symbol.for("react.client.reference"),Rt=v0.__CLIENT_INTERNALS_DO_NOT_USE_OR_WARN_USERS_THEY_CANNOT_UPGRADE,cu,Hp,uu=!1,Ko=Array.isArray,x0=a.rendererVersion,T0=a.rendererPackageName,zp=a.extraDevToolsConfig,Gs=a.getPublicInstance,M0=a.getRootHostContext,y0=a.getChildHostContext,b0=a.prepareForCommit,A0=a.resetAfterCommit,R0=a.createInstance,fu=a.appendInitialChild,Gp=a.finalizeInitialChildren,Qo=a.shouldSetTextContent,Vp=a.createTextInstance,C0=a.scheduleTimeout,U0=a.cancelTimeout,du=a.noTimeout,Ta=a.isPrimaryRenderer;a.warnsIfNotActing;var ai=a.supportsMutation,Ga=a.supportsPersistence,Bi=a.supportsHydration,Xp=a.getInstanceFromNode;a.beforeActiveInstanceBlur,a.afterActiveInstanceBlur;var D0=a.preparePortalMount;a.prepareScopeUpdate,a.getInstanceFromScope;var gi=a.setCurrentUpdatePriority,fr=a.getCurrentUpdatePriority,w0=a.resolveUpdatePriority;a.resolveEventType,a.resolveEventTimeStamp;var N0=a.shouldAttemptEagerTransition,L0=a.detachDeletedInstance;a.requestPostPaintCallback;var O0=a.maySuspendCommit,Wp=a.preloadInstance,P0=a.startSuspendingCommit,kp=a.suspendInstance,I0=a.waitForCommitToBeReady,Kr=a.NotPendingTransition,dr=a.HostTransitionContext,B0=a.resetFormInstance;a.bindToConsole;var F0=a.supportsMicrotasks,H0=a.scheduleMicrotask,Vs=a.supportsTestSelectors,z0=a.findFiberRoot,G0=a.getBoundingRect,V0=a.getTextContent,Xs=a.isHiddenSubtree,X0=a.matchAccessibilityRole,W0=a.setFocusIfFocusable,k0=a.setupIntersectionObserver,j0=a.appendChild,Y0=a.appendChildToContainer,q0=a.commitTextUpdate,Z0=a.commitMount,K0=a.commitUpdate,Q0=a.insertBefore,J0=a.insertInContainerBefore,$0=a.removeChild,eE=a.removeChildFromContainer,jp=a.resetTextContent,tE=a.hideInstance,nE=a.hideTextInstance,iE=a.unhideInstance,aE=a.unhideTextInstance,rE=a.clearContainer,sE=a.cloneInstance,Yp=a.createContainerChildSet,qp=a.appendChildToContainerChildSet,oE=a.finalizeContainerChildren,Zp=a.replaceContainerChildren,Kp=a.cloneHiddenInstance,Qp=a.cloneHiddenTextInstance,hu=a.isSuspenseInstancePending,pu=a.isSuspenseInstanceFallback,lE=a.getSuspenseInstanceFallbackErrorDetails,cE=a.registerSuspenseInstanceRetry,uE=a.canHydrateFormStateMarker,fE=a.isFormStateMarkerMatching,Jp=a.getNextHydratableSibling,$p=a.getFirstHydratableChild,dE=a.getFirstHydratableChildWithinContainer,hE=a.getFirstHydratableChildWithinSuspenseInstance,pE=a.canHydrateInstance,mE=a.canHydrateTextInstance,vE=a.canHydrateSuspenseInstance,gE=a.hydrateInstance,_E=a.hydrateTextInstance,EE=a.hydrateSuspenseInstance,SE=a.getNextHydratableInstanceAfterSuspenseInstance,xE=a.commitHydratedContainer,TE=a.commitHydratedSuspenseInstance,ME=a.clearSuspenseBoundary,yE=a.clearSuspenseBoundaryFromContainer,em=a.shouldDeleteUnhydratedTailInstances;a.diffHydratedPropsForDevWarnings,a.diffHydratedTextForDevWarnings,a.describeHydratableInstanceForDevWarnings;var bE=a.validateHydratableInstance,AE=a.validateHydratableTextInstance,Fi=a.supportsResources,tm=a.isHostHoistableType,mu=a.getHoistableRoot,nm=a.getResource,im=a.acquireResource,am=a.releaseResource,RE=a.hydrateHoistable,rm=a.mountHoistable,sm=a.unmountHoistable,CE=a.createHoistableInstance,UE=a.prepareToCommitHoistables,DE=a.mayResourceSuspendCommit,om=a.preloadResource,wE=a.suspendResource,ri=a.supportsSingletons,lm=a.resolveSingletonInstance,NE=a.clearSingleton,LE=a.acquireSingletonInstance,OE=a.releaseSingletonInstance,cm=a.isHostSingletonType,vu=[],Qr=-1,Jr={},Ri=Math.clz32?Math.clz32:D,PE=Math.log,IE=Math.LN2,Jo=128,$o=4194304,el=Ai.unstable_scheduleCallback,gu=Ai.unstable_cancelCallback,BE=Ai.unstable_shouldYield,FE=Ai.unstable_requestPaint,ea=Ai.unstable_now,um=Ai.unstable_ImmediatePriority,HE=Ai.unstable_UserBlockingPriority,_u=Ai.unstable_NormalPriority,zE=Ai.unstable_IdlePriority,GE=Ai.log,VE=Ai.unstable_setDisableYieldValue,Ws=null,Ci=null,Ui=typeof Object.is=="function"?Object.is:re,fm=new WeakMap,$r=[],es=0,tl=null,nl=0,Hi=[],zi=0,hr=null,Ma=1,ya="",$n=S(null),ks=S(null),Va=S(null),il=S(null),di=null,si=null,qt=!1,ta=null,la=!1,Eu=Error(o(519)),Gi=[],ts=0,Su=0,al=null,ns=null,xu=!1,rl=!1,Tu=!1,is=0,js=null,Mu=0,as=0,rs=null,Xa=!1,yu=!1,XE=Object.prototype.hasOwnProperty,Ys=Error(o(460)),bu=Error(o(474)),sl={then:function(){}},ss=null,os=null,qs=0,pr=mi(!0),dm=mi(!1),ls=S(null),ol=S(0),Vi=S(null),ca=null,Vn=S(0),Wa=0,It=null,un=null,Fn=null,ll=!1,cs=!1,mr=!1,cl=0,Zs=0,us=null,WE=0,Au=function(){return{lastEffect:null,events:null,stores:null,memoCache:null}},ua={readContext:ii,use:ze,useCallback:pn,useContext:pn,useEffect:pn,useImperativeHandle:pn,useLayoutEffect:pn,useInsertionEffect:pn,useMemo:pn,useReducer:pn,useRef:pn,useState:pn,useDebugValue:pn,useDeferredValue:pn,useTransition:pn,useSyncExternalStore:pn,useId:pn};ua.useCacheRefresh=pn,ua.useMemoCache=pn,ua.useHostTransitionStatus=pn,ua.useFormState=pn,ua.useActionState=pn,ua.useOptimistic=pn;var vr={readContext:ii,use:ze,useCallback:function(t,n){return Pe().memoizedState=[t,n===void 0?null:n],t},useContext:ii,useEffect:Xr,useImperativeHandle:function(t,n,r){r=r!=null?r.concat([t]):null,Bn(4194308,4,ph.bind(null,n,t),r)},useLayoutEffect:function(t,n){return Bn(4194308,4,t,n)},useInsertionEffect:function(t,n){Bn(4,2,t,n)},useMemo:function(t,n){var r=Pe();n=n===void 0?null:n;var l=t();if(mr){q(!0);try{t()}finally{q(!1)}}return r.memoizedState=[l,n],l},useReducer:function(t,n,r){var l=Pe();if(r!==void 0){var f=r(n);if(mr){q(!0);try{r(n)}finally{q(!1)}}}else f=n;return l.memoizedState=l.baseState=f,t={pending:null,lanes:0,dispatch:null,lastRenderedReducer:t,lastRenderedState:f},l.queue=t,t=t.dispatch=J_.bind(null,It,t),[l.memoizedState,t]},useRef:function(t){var n=Pe();return t={current:t},n.memoizedState=t},useState:function(t){t=qe(t);var n=t.queue,r=Mh.bind(null,It,n);return n.dispatch=r,[t.memoizedState,r]},useDebugValue:gc,useDeferredValue:function(t,n){var r=Pe();return _c(r,t,n)},useTransition:function(){var t=qe(!1);return t=Eh.bind(null,It,t.queue,!0,!1),Pe().memoizedState=t,[!1,t]},useSyncExternalStore:function(t,n,r){var l=It,f=Pe();if(qt){if(r===void 0)throw Error(o(407));r=r()}else{if(r=n(),mn===null)throw Error(o(349));(jt&60)!==0||Ie(l,n,r)}f.memoizedState=r;var p={value:r,getSnapshot:n};return f.queue=p,Xr(Ye.bind(null,l,p,t),[t]),l.flags|=2048,In(9,Be.bind(null,l,p,r,n),{destroy:void 0},null),r},useId:function(){var t=Pe(),n=mn.identifierPrefix;if(qt){var r=ya,l=Ma;r=(l&~(1<<32-Ri(l)-1)).toString(32)+r,n=":"+n+"R"+r,r=cl++,0<r&&(n+="H"+r.toString(32)),n+=":"}else r=WE++,n=":"+n+"r"+r.toString(32)+":";return t.memoizedState=n},useCacheRefresh:function(){return Pe().memoizedState=Q_.bind(null,It)}};vr.useMemoCache=w,vr.useHostTransitionStatus=Ec,vr.useFormState=rn,vr.useActionState=rn,vr.useOptimistic=function(t){var n=Pe();n.memoizedState=n.baseState=t;var r={pending:null,lanes:0,dispatch:null,lastRenderedReducer:null,lastRenderedState:null};return n.queue=r,n=Sc.bind(null,It,!0,r),r.dispatch=n,[t,n]};var ka={readContext:ii,use:ze,useCallback:vh,useContext:ii,useEffect:Ji,useImperativeHandle:mh,useInsertionEffect:dh,useLayoutEffect:hh,useMemo:gh,useReducer:$,useRef:ui,useState:function(){return $(V)},useDebugValue:gc,useDeferredValue:function(t,n){var r=Ae();return _h(r,un.memoizedState,t,n)},useTransition:function(){var t=$(V)[0],n=Ae().memoizedState;return[typeof t=="boolean"?t:Xe(t),n]},useSyncExternalStore:be,useId:xh};ka.useCacheRefresh=Th,ka.useMemoCache=w,ka.useHostTransitionStatus=Ec,ka.useFormState=Qn,ka.useActionState=Qn,ka.useOptimistic=function(t,n){var r=Ae();return ft(r,un,t,n)};var gr={readContext:ii,use:ze,useCallback:vh,useContext:ii,useEffect:Ji,useImperativeHandle:mh,useInsertionEffect:dh,useLayoutEffect:hh,useMemo:gh,useReducer:J,useRef:ui,useState:function(){return J(V)},useDebugValue:gc,useDeferredValue:function(t,n){var r=Ae();return un===null?_c(r,t,n):_h(r,un.memoizedState,t,n)},useTransition:function(){var t=J(V)[0],n=Ae().memoizedState;return[typeof t=="boolean"?t:Xe(t),n]},useSyncExternalStore:be,useId:xh};gr.useCacheRefresh=Th,gr.useMemoCache=w,gr.useHostTransitionStatus=Ec,gr.useFormState=sn,gr.useActionState=sn,gr.useOptimistic=function(t,n){var r=Ae();return un!==null?ft(r,un,t,n):(r.baseState=t,[t,r.queue.dispatch])};var Ru={isMounted:function(t){return(t=t._reactInternals)?m(t)===t:!1},enqueueSetState:function(t,n,r){t=t._reactInternals;var l=bi(),f=ye(l);f.payload=n,r!=null&&(f.callback=r),n=Ce(t,f,l),n!==null&&(fi(n,t,l),tt(n,t,l))},enqueueReplaceState:function(t,n,r){t=t._reactInternals;var l=bi(),f=ye(l);f.tag=1,f.payload=n,r!=null&&(f.callback=r),n=Ce(t,f,l),n!==null&&(fi(n,t,l),tt(n,t,l))},enqueueForceUpdate:function(t,n){t=t._reactInternals;var r=bi(),l=ye(r);l.tag=2,n!=null&&(l.callback=n),n=Ce(t,l,r),n!==null&&(fi(n,t,r),tt(n,t,r))}},hm=typeof reportError=="function"?reportError:function(t){if(typeof window=="object"&&typeof window.ErrorEvent=="function"){var n=new window.ErrorEvent("error",{bubbles:!0,cancelable:!0,message:typeof t=="object"&&t!==null&&typeof t.message=="string"?String(t.message):String(t),error:t});if(!window.dispatchEvent(n))return}else if(typeof process=="object"&&typeof process.emit=="function"){process.emit("uncaughtException",t);return}console.error(t)},pm=Error(o(461)),kn=!1,Cu={dehydrated:null,treeContext:null,retryLane:0},ul=S(null),_r=null,ba=null,kE=typeof AbortController<"u"?AbortController:function(){var t=[],n=this.signal={aborted:!1,addEventListener:function(r,l){t.push(l)}};this.abort=function(){n.aborted=!0,t.forEach(function(r){return r()})}},jE=Ai.unstable_scheduleCallback,YE=Ai.unstable_NormalPriority,Dn={$$typeof:Ha,Consumer:null,Provider:null,_currentValue:null,_currentValue2:null,_threadCount:0},mm=Rt.S;Rt.S=function(t,n){typeof n=="object"&&n!==null&&typeof n.then=="function"&&ve(t,n),mm!==null&&mm(t,n)};var Er=S(null),Aa=!1,wn=!1,Uu=!1,vm=typeof WeakSet=="function"?WeakSet:Set,jn=null,gm=!1,Hn=null,Di=!1,na=null,fs=8192,qE={getCacheForType:function(t){var n=ii(Dn),r=n.data.get(t);return r===void 0&&(r=t(),n.data.set(t,r)),r}},fl=0,dl=1,hl=2,pl=3,ml=4;if(typeof Symbol=="function"&&Symbol.for){var Ks=Symbol.for;fl=Ks("selector.component"),dl=Ks("selector.has_pseudo_class"),hl=Ks("selector.role"),pl=Ks("selector.test_id"),ml=Ks("selector.text")}var ZE=typeof WeakMap=="function"?WeakMap:Map,fn=0,mn=null,zt=null,jt=0,vn=0,wi=null,Ra=!1,ds=!1,Du=!1,Ca=0,Nn=0,ja=0,Sr=0,wu=0,Xi=0,hs=0,Qs=null,fa=null,Nu=!1,Lu=0,Js=1/0,vl=null,Ya=null,gl=!1,xr=null,$s=0,Ou=0,Pu=null,eo=0,Iu=null;return Ht.attemptContinuousHydration=function(t){if(t.tag===13){var n=Pt(t,67108864);n!==null&&fi(n,t,67108864),nu(t,67108864)}},Ht.attemptHydrationAtCurrentPriority=function(t){if(t.tag===13){var n=bi(),r=Pt(t,n);r!==null&&fi(r,t,n),nu(t,n)}},Ht.attemptSynchronousHydration=function(t){switch(t.tag){case 3:if(t=t.stateNode,t.current.memoizedState.isDehydrated){var n=U(t.pendingLanes);if(n!==0){for(t.pendingLanes|=2,t.entangledLanes|=2;n;){var r=1<<31-Ri(n);t.entanglements[1]|=r,n&=~r}bt(t),(fn&6)===0&&(Js=ea()+500,Ft(0))}}break;case 13:n=Pt(t,2),n!==null&&fi(n,t,2),vp(),nu(t,2)}},Ht.batchedUpdates=function(t,n){return t(n)},Ht.createComponentSelector=function(t){return{$$typeof:fl,value:t}},Ht.createContainer=function(t,n,r,l,f,p,O,Y,ae,Se){return Dp(t,n,!1,null,r,l,p,O,Y,ae,Se,null)},Ht.createHasPseudoClassSelector=function(t){return{$$typeof:dl,value:t}},Ht.createHydrationContainer=function(t,n,r,l,f,p,O,Y,ae,Se,Ve,$e,it){return t=Dp(r,l,!0,t,f,p,Y,ae,Se,Ve,$e,it),t.context=wp(null),r=t.current,l=bi(),f=ye(l),f.callback=n??null,Ce(r,f,l),t.current.lanes=l,B(t,l),bt(t),t},Ht.createPortal=function(t,n,r){var l=3<arguments.length&&arguments[3]!==void 0?arguments[3]:null;return{$$typeof:qr,key:l==null?null:""+l,children:t,containerInfo:n,implementation:r}},Ht.createRoleSelector=function(t){return{$$typeof:hl,value:t}},Ht.createTestNameSelector=function(t){return{$$typeof:pl,value:t}},Ht.createTextSelector=function(t){return{$$typeof:ml,value:t}},Ht.defaultOnCaughtError=function(t){console.error(t)},Ht.defaultOnRecoverableError=function(t){hm(t)},Ht.defaultOnUncaughtError=function(t){hm(t)},Ht.deferredUpdates=function(t){var n=Rt.T,r=fr();try{return gi(32),Rt.T=null,t()}finally{gi(r),Rt.T=n}},Ht.discreteUpdates=function(t,n,r,l,f){var p=Rt.T,O=fr();try{return gi(2),Rt.T=null,t(n,r,l,f)}finally{gi(O),Rt.T=p,fn===0&&(Js=ea()+500)}},Ht.findAllNodes=Yc,Ht.findBoundingRects=function(t,n){if(!Vs)throw Error(o(363));n=Yc(t,n),t=[];for(var r=0;r<n.length;r++)t.push(G0(n[r]));for(n=t.length-1;0<n;n--){r=t[n];for(var l=r.x,f=l+r.width,p=r.y,O=p+r.height,Y=n-1;0<=Y;Y--)if(n!==Y){var ae=t[Y],Se=ae.x,Ve=Se+ae.width,$e=ae.y,it=$e+ae.height;if(l>=Se&&p>=$e&&f<=Ve&&O<=it){t.splice(n,1);break}else if(l!==Se||r.width!==ae.width||it<p||$e>O){if(!(p!==$e||r.height!==ae.height||Ve<l||Se>f)){Se>l&&(ae.width+=Se-l,ae.x=l),Ve<f&&(ae.width=f-Se),t.splice(n,1);break}}else{$e>p&&(ae.height+=$e-p,ae.y=p),it<O&&(ae.height=O-$e),t.splice(n,1);break}}}return t},Ht.findHostInstance=Np,Ht.findHostInstanceWithNoPortals=function(t){return t=M(t),t=t!==null?C(t):null,t===null?null:Gs(t.stateNode)},Ht.findHostInstanceWithWarning=function(t){return Np(t)},Ht.flushPassiveEffects=cr,Ht.flushSyncFromReconciler=function(t){var n=fn;fn|=1;var r=Rt.T,l=fr();try{if(gi(2),Rt.T=null,t)return t()}finally{gi(l),Rt.T=r,fn=n,(fn&6)===0&&Ft(0)}},Ht.flushSyncWork=vp,Ht.focusWithin=function(t,n){if(!Vs)throw Error(o(363));for(t=Wc(t),n=dp(t,n),n=Array.from(n),t=0;t<n.length;){var r=n[t++],l=r.tag;if(!Xs(r)){if((l===5||l===26||l===27)&&W0(r.stateNode))return!0;for(r=r.child;r!==null;)n.push(r),r=r.sibling}}return!1},Ht.getFindAllNodesFailureDescription=function(t,n){if(!Vs)throw Error(o(363));var r=0,l=[];t=[Wc(t),0];for(var f=0;f<t.length;){var p=t[f++],O=p.tag,Y=t[f++],ae=n[Y];if((O!==5&&O!==26&&O!==27||!Xs(p))&&(kc(p,ae)&&(l.push(jc(ae)),Y++,Y>r&&(r=Y)),Y<n.length))for(p=p.child;p!==null;)t.push(p,Y),p=p.sibling}if(r<n.length){for(t=[];r<n.length;r++)t.push(jc(n[r]));return`findAllNodes was able to match part of the selector:
  `+(l.join(" > ")+`

No matching component was found for:
  `)+t.join(" > ")}return null},Ht.getPublicRootInstance=function(t){if(t=t.current,!t.child)return null;switch(t.child.tag){case 27:case 5:return Gs(t.child.stateNode);default:return t.child.stateNode}},Ht.injectIntoDevTools=function(){var t={bundleType:0,version:x0,rendererPackageName:T0,currentDispatcherRef:Rt,findFiberByHostInstance:Xp,reconcilerVersion:"19.0.0"};if(zp!==null&&(t.rendererConfig=zp),typeof __REACT_DEVTOOLS_GLOBAL_HOOK__>"u")t=!1;else{var n=__REACT_DEVTOOLS_GLOBAL_HOOK__;if(n.isDisabled||!n.supportsFiber)t=!0;else{try{Ws=n.inject(t),Ci=n}catch{}t=!!n.checkDCE}}return t},Ht.isAlreadyRendering=function(){return!1},Ht.observeVisibleRects=function(t,n,r,l){if(!Vs)throw Error(o(363));t=Yc(t,n);var f=k0(t,r,l).disconnect;return{disconnect:function(){f()}}},Ht.shouldError=function(){return null},Ht.shouldSuspend=function(){return!1},Ht.startHostTransition=function(t,n,r,l){if(t.tag!==5)throw Error(o(476));var f=Sh(t).queue;Eh(t,f,n,Kr,r===null?s:function(){var p=Sh(t).next.queue;return Ls(t,p,{},bi()),r(l)})},Ht.updateContainer=function(t,n,r,l){var f=n.current,p=bi();return Lp(f,p,t,n,r,l),p},Ht.updateContainerSync=function(t,n,r,l){return n.tag===0&&cr(),Lp(n.current,2,t,n,r,l),2},Ht},e.exports.default=e.exports,Object.defineProperty(e.exports,"__esModule",{value:!0})})(Zu)),Zu.exports}var Jm;function hC(){return Jm||(Jm=1,qu.exports=dC()),qu.exports}var pC=hC();const mC=Fv(pC);var $m=r_();function qd(e,a,i){if(!e)return;if(i(e)===!0)return e;let s=a?e.return:e.child;for(;s;){const o=qd(s,a,i);if(o)return o;s=a?null:s.sibling}}function s_(e){try{return Object.defineProperties(e,{_currentRenderer:{get(){return null},set(){}},_currentRenderer2:{get(){return null},set(){}}})}catch{return e}}const Zd=s_(X.createContext(null));class o_ extends X.Component{render(){return X.createElement(Zd.Provider,{value:this._reactInternals},this.props.children)}}function l_(){const e=X.useContext(Zd);if(e===null)throw new Error("its-fine: useFiber must be called within a <FiberProvider />!");const a=X.useId();return X.useMemo(()=>{for(const i of[e,e==null?void 0:e.alternate]){if(!i)continue;const s=qd(i,!1,o=>{let c=o.memoizedState;for(;c;){if(c.memoizedState===a)return!0;c=c.next}});if(s)return s}},[e,a])}const vC=Symbol.for("react.context"),gC=e=>e!==null&&typeof e=="object"&&"$$typeof"in e&&e.$$typeof===vC;function _C(){const e=l_(),[a]=X.useState(()=>new Map);a.clear();let i=e;for(;i;){const s=i.type;gC(s)&&s!==Zd&&!a.has(s)&&a.set(s,X.use(s_(s))),i=i.return}return a}function EC(){const e=_C();return X.useMemo(()=>Array.from(e.keys()).reduce((a,i)=>s=>X.createElement(a,null,X.createElement(i.Provider,{...s,value:e.get(i)})),a=>X.createElement(o_,{...a})),[e])}function c_(e){let a=e.root;for(;a.getState().previousRoot;)a=a.getState().previousRoot;return a}const u_=e=>e&&e.isOrthographicCamera,SC=e=>e&&e.hasOwnProperty("current"),xC=e=>e!=null&&(typeof e=="string"||typeof e=="number"||e.isColor),Po=((e,a)=>typeof window<"u"&&(((e=window.document)==null?void 0:e.createElement)||((a=window.navigator)==null?void 0:a.product)==="ReactNative"))()?X.useLayoutEffect:X.useEffect;function Kd(e){const a=X.useRef(e);return Po(()=>void(a.current=e),[e]),a}function TC(){const e=l_(),a=EC();return X.useMemo(()=>({children:i})=>{const o=!!qd(e,!0,c=>c.type===X.StrictMode)?X.StrictMode:X.Fragment;return F.jsx(o,{children:F.jsx(a,{children:i})})},[e,a])}function MC({set:e}){return Po(()=>(e(new Promise(()=>null)),()=>e(!1)),[e]),null}const yC=(e=>(e=class extends X.Component{constructor(...i){super(...i),this.state={error:!1}}componentDidCatch(i){this.props.set(i)}render(){return this.state.error?null:this.props.children}},e.getDerivedStateFromError=()=>({error:!0}),e))();function f_(e){var a;const i=typeof window<"u"?(a=window.devicePixelRatio)!=null?a:2:1;return Array.isArray(e)?Math.min(Math.max(e[0],i),e[1]):e}function ms(e){var a;return(a=e.__r3f)==null?void 0:a.root.getState()}const Mn={obj:e=>e===Object(e)&&!Mn.arr(e)&&typeof e!="function",fun:e=>typeof e=="function",str:e=>typeof e=="string",num:e=>typeof e=="number",boo:e=>typeof e=="boolean",und:e=>e===void 0,nul:e=>e===null,arr:e=>Array.isArray(e),equ(e,a,{arrays:i="shallow",objects:s="reference",strict:o=!0}={}){if(typeof e!=typeof a||!!e!=!!a)return!1;if(Mn.str(e)||Mn.num(e)||Mn.boo(e))return e===a;const c=Mn.obj(e);if(c&&s==="reference")return e===a;const u=Mn.arr(e);if(u&&i==="reference")return e===a;if((u||c)&&e===a)return!0;let d;for(d in e)if(!(d in a))return!1;if(c&&i==="shallow"&&s==="shallow"){for(d in o?a:e)if(!Mn.equ(e[d],a[d],{strict:o,objects:"reference"}))return!1}else for(d in o?a:e)if(e[d]!==a[d])return!1;if(Mn.und(d)){if(u&&e.length===0&&a.length===0||c&&Object.keys(e).length===0&&Object.keys(a).length===0)return!0;if(e!==a)return!1}return!0}};function bC(e){const a={nodes:{},materials:{},meshes:{}};return e&&e.traverse(i=>{i.name&&(a.nodes[i.name]=i),i.material&&!a.materials[i.material.name]&&(a.materials[i.material.name]=i.material),i.isMesh&&!a.meshes[i.name]&&(a.meshes[i.name]=i)}),a}function AC(e){e.type!=="Scene"&&(e.dispose==null||e.dispose());for(const a in e){const i=e[a];(i==null?void 0:i.type)!=="Scene"&&(i==null||i.dispose==null||i.dispose())}}const d_=["children","key","ref"];function RC(e){const a={};for(const i in e)d_.includes(i)||(a[i]=e[i]);return a}function Ql(e,a,i,s){const o=e;let c=o==null?void 0:o.__r3f;return c||(c={root:a,type:i,parent:null,children:[],props:RC(s),object:o,eventCount:0,handlers:{},isHidden:!1},o&&(o.__r3f=c)),c}function Co(e,a){if(!a.includes("-"))return{root:e,key:a,target:e[a]};if(a in e)return{root:e,key:a,target:e[a]};let i=e;const s=a.split("-");for(const o of s){if(typeof i!="object"||i===null){if(i!==void 0){const c=s.slice(s.indexOf(o)).join("-");return{root:i,key:c,target:void 0}}return{root:e,key:a,target:void 0}}a=o,e=i,i=i[a]}return{root:e,key:a,target:i}}const ev=/-\d+$/;function Jl(e,a){if(Mn.str(a.props.attach)){if(ev.test(a.props.attach)){const o=a.props.attach.replace(ev,""),{root:c,key:u}=Co(e.object,o);Array.isArray(c[u])||(c[u]=[])}const{root:i,key:s}=Co(e.object,a.props.attach);a.previousAttach=i[s],i[s]=a.object}else Mn.fun(a.props.attach)&&(a.previousAttach=a.props.attach(e.object,a.object))}function $l(e,a){if(Mn.str(a.props.attach)){const{root:i,key:s}=Co(e.object,a.props.attach),o=a.previousAttach;o===void 0?delete i[s]:i[s]=o}else a.previousAttach==null||a.previousAttach(e.object,a.object);delete a.previousAttach}const ld=[...d_,"args","dispose","attach","object","onUpdate","dispose"],tv=new Map;function CC(e){let a=tv.get(e.constructor);try{a||(a=new e.constructor,tv.set(e.constructor,a))}catch{}return a}function UC(e,a){const i={};for(const s in a)if(!ld.includes(s)&&!Mn.equ(a[s],e.props[s])){i[s]=a[s];for(const o in a)o.startsWith(`${s}-`)&&(i[o]=a[o])}for(const s in e.props){if(ld.includes(s)||a.hasOwnProperty(s))continue;const{root:o,key:c}=Co(e.object,s);if(o.constructor&&o.constructor.length===0){const u=CC(o);Mn.und(u)||(i[c]=u[c])}else i[c]=0}return i}const DC=["map","emissiveMap","sheenColorMap","specularColorMap","envMap"],wC=/^on(Pointer|Click|DoubleClick|ContextMenu|Wheel)/;function ma(e,a){var i;const s=e.__r3f,o=s&&c_(s).getState(),c=s==null?void 0:s.eventCount;for(const d in a){let h=a[d];if(ld.includes(d))continue;if(s&&wC.test(d)){typeof h=="function"?s.handlers[d]=h:delete s.handlers[d],s.eventCount=Object.keys(s.handlers).length;continue}if(h===void 0)continue;let{root:g,key:_,target:m}=Co(e,d);if(m===void 0&&(typeof g!="object"||g===null))throw Error(`R3F: Cannot set "${d}". Ensure it is an object before setting "${_}".`);if(m instanceof Kl&&h instanceof Kl)m.mask=h.mask;else if(m instanceof xt&&xC(h))m.set(h);else if(m!==null&&typeof m=="object"&&typeof m.set=="function"&&typeof m.copy=="function"&&h!=null&&h.constructor&&m.constructor===h.constructor)m.copy(h);else if(m!==null&&typeof m=="object"&&typeof m.set=="function"&&Array.isArray(h))typeof m.fromArray=="function"?m.fromArray(h):m.set(...h);else if(m!==null&&typeof m=="object"&&typeof m.set=="function"&&typeof h=="number")typeof m.setScalar=="function"?m.setScalar(h):m.set(h);else{var u;g[_]=h,o&&!o.linear&&DC.includes(_)&&(u=g[_])!=null&&u.isTexture&&g[_].format===oi&&g[_].type===Ln&&(g[_].colorSpace=Cn)}}if(s!=null&&s.parent&&o!=null&&o.internal&&(i=s.object)!=null&&i.isObject3D&&c!==s.eventCount){const d=s.object,h=o.internal.interaction.indexOf(d);h>-1&&o.internal.interaction.splice(h,1),s.eventCount&&d.raycast!==null&&o.internal.interaction.push(d)}return s&&s.props.attach===void 0&&(s.object.isBufferGeometry?s.props.attach="geometry":s.object.isMaterial&&(s.props.attach="material")),s&&Ns(s),e}function Ns(e){var a;if(!e.parent)return;e.props.onUpdate==null||e.props.onUpdate(e.object);const i=(a=e.root)==null||a.getState==null?void 0:a.getState();i&&i.internal.frames===0&&i.invalidate()}function h_(e,a){e.manual||(u_(e)?(e.left=a.width/-2,e.right=a.width/2,e.top=a.height/2,e.bottom=a.height/-2):e.aspect=a.width/a.height,e.updateProjectionMatrix())}const hi=e=>e==null?void 0:e.isObject3D;function xl(e){return(e.eventObject||e.object).uuid+"/"+e.index+e.instanceId}function p_(e,a,i,s){const o=i.get(a);o&&(i.delete(a),i.size===0&&(e.delete(s),o.target.releasePointerCapture(s)))}function NC(e,a){const{internal:i}=e.getState();i.interaction=i.interaction.filter(s=>s!==a),i.initialHits=i.initialHits.filter(s=>s!==a),i.hovered.forEach((s,o)=>{(s.eventObject===a||s.object===a)&&i.hovered.delete(o)}),i.capturedMap.forEach((s,o)=>{p_(i.capturedMap,a,s,o)})}function LC(e){function a(h){const{internal:g}=e.getState(),_=h.offsetX-g.initialClick[0],m=h.offsetY-g.initialClick[1];return Math.round(Math.sqrt(_*_+m*m))}function i(h){return h.filter(g=>["Move","Over","Enter","Out","Leave"].some(_=>{var m;return(m=g.__r3f)==null?void 0:m.handlers["onPointer"+_]}))}function s(h,g){const _=e.getState(),m=new Set,E=[],M=g?g(_.internal.interaction):_.internal.interaction;for(let v=0;v<M.length;v++){const T=ms(M[v]);T&&(T.raycaster.camera=void 0)}_.previousRoot||_.events.compute==null||_.events.compute(h,_);function R(v){const T=ms(v);if(!T||!T.events.enabled||T.raycaster.camera===null)return[];if(T.raycaster.camera===void 0){var D;T.events.compute==null||T.events.compute(h,T,(D=T.previousRoot)==null?void 0:D.getState()),T.raycaster.camera===void 0&&(T.raycaster.camera=null)}return T.raycaster.camera?T.raycaster.intersectObject(v,!0):[]}let C=M.flatMap(R).sort((v,T)=>{const D=ms(v.object),U=ms(T.object);return!D||!U?v.distance-T.distance:U.events.priority-D.events.priority||v.distance-T.distance}).filter(v=>{const T=xl(v);return m.has(T)?!1:(m.add(T),!0)});_.events.filter&&(C=_.events.filter(C,_));for(const v of C){let T=v.object;for(;T;){var S;(S=T.__r3f)!=null&&S.eventCount&&E.push({...v,eventObject:T}),T=T.parent}}if("pointerId"in h&&_.internal.capturedMap.has(h.pointerId))for(let v of _.internal.capturedMap.get(h.pointerId).values())m.has(xl(v.intersection))||E.push(v.intersection);return E}function o(h,g,_,m){if(h.length){const E={stopped:!1};for(const M of h){let R=ms(M.object);if(R||M.object.traverseAncestors(C=>{const S=ms(C);if(S)return R=S,!1}),R){const{raycaster:C,pointer:S,camera:v,internal:T}=R,D=new et(S.x,S.y,0).unproject(v),U=x=>{var y,B;return(y=(B=T.capturedMap.get(x))==null?void 0:B.has(M.eventObject))!=null?y:!1},L=x=>{const y={intersection:M,target:g.target};T.capturedMap.has(x)?T.capturedMap.get(x).set(M.eventObject,y):T.capturedMap.set(x,new Map([[M.eventObject,y]])),g.target.setPointerCapture(x)},N=x=>{const y=T.capturedMap.get(x);y&&p_(T.capturedMap,M.eventObject,y,x)};let z={};for(let x in g){let y=g[x];typeof y!="function"&&(z[x]=y)}let P={...M,...z,pointer:S,intersections:h,stopped:E.stopped,delta:_,unprojectedPoint:D,ray:C.ray,camera:v,stopPropagation(){const x="pointerId"in g&&T.capturedMap.get(g.pointerId);if((!x||x.has(M.eventObject))&&(P.stopped=E.stopped=!0,T.hovered.size&&Array.from(T.hovered.values()).find(y=>y.eventObject===M.eventObject))){const y=h.slice(0,h.indexOf(M));c([...y,M])}},target:{hasPointerCapture:U,setPointerCapture:L,releasePointerCapture:N},currentTarget:{hasPointerCapture:U,setPointerCapture:L,releasePointerCapture:N},nativeEvent:g};if(m(P),E.stopped===!0)break}}}return h}function c(h){const{internal:g}=e.getState();for(const _ of g.hovered.values())if(!h.length||!h.find(m=>m.object===_.object&&m.index===_.index&&m.instanceId===_.instanceId)){const E=_.eventObject.__r3f;if(g.hovered.delete(xl(_)),E!=null&&E.eventCount){const M=E.handlers,R={..._,intersections:h};M.onPointerOut==null||M.onPointerOut(R),M.onPointerLeave==null||M.onPointerLeave(R)}}}function u(h,g){for(let _=0;_<g.length;_++){const m=g[_].__r3f;m==null||m.handlers.onPointerMissed==null||m.handlers.onPointerMissed(h)}}function d(h){switch(h){case"onPointerLeave":case"onPointerCancel":return()=>c([]);case"onLostPointerCapture":return g=>{const{internal:_}=e.getState();"pointerId"in g&&_.capturedMap.has(g.pointerId)&&requestAnimationFrame(()=>{_.capturedMap.has(g.pointerId)&&(_.capturedMap.delete(g.pointerId),c([]))})}}return function(_){const{onPointerMissed:m,internal:E}=e.getState();E.lastEvent.current=_;const M=h==="onPointerMove",R=h==="onClick"||h==="onContextMenu"||h==="onDoubleClick",S=s(_,M?i:void 0),v=R?a(_):0;h==="onPointerDown"&&(E.initialClick=[_.offsetX,_.offsetY],E.initialHits=S.map(D=>D.eventObject)),R&&!S.length&&v<=2&&(u(_,E.interaction),m&&m(_)),M&&c(S);function T(D){const U=D.eventObject,L=U.__r3f;if(!(L!=null&&L.eventCount))return;const N=L.handlers;if(M){if(N.onPointerOver||N.onPointerEnter||N.onPointerOut||N.onPointerLeave){const z=xl(D),P=E.hovered.get(z);P?P.stopped&&D.stopPropagation():(E.hovered.set(z,D),N.onPointerOver==null||N.onPointerOver(D),N.onPointerEnter==null||N.onPointerEnter(D))}N.onPointerMove==null||N.onPointerMove(D)}else{const z=N[h];z?(!R||E.initialHits.includes(U))&&(u(_,E.interaction.filter(P=>!E.initialHits.includes(P))),z(D)):R&&E.initialHits.includes(U)&&u(_,E.interaction.filter(P=>!E.initialHits.includes(P)))}}o(S,_,v,T)}}return{handlePointer:d}}const nv=e=>!!(e!=null&&e.render),Qd=X.createContext(null),OC=(e,a)=>{const i=n_((d,h)=>{const g=new et,_=new et,m=new et;function E(v=h().camera,T=_,D=h().size){const{width:U,height:L,top:N,left:z}=D,P=U/L;T.isVector3?m.copy(T):m.set(...T);const x=v.getWorldPosition(g).distanceTo(m);if(u_(v))return{width:U/v.zoom,height:L/v.zoom,top:N,left:z,factor:1,distance:x,aspect:P};{const y=v.fov*Math.PI/180,B=2*Math.tan(y/2)*x,Z=B*(U/L);return{width:Z,height:B,top:N,left:z,factor:U/Z,distance:x,aspect:P}}}let M;const R=v=>d(T=>({performance:{...T.performance,current:v}})),C=new Xt;return{set:d,get:h,gl:null,camera:null,raycaster:null,events:{priority:1,enabled:!0,connected:!1},scene:null,xr:null,invalidate:(v=1)=>e(h(),v),advance:(v,T)=>a(v,T,h()),legacy:!1,linear:!1,flat:!1,controls:null,clock:new Hg,pointer:C,mouse:C,frameloop:"always",onPointerMissed:void 0,performance:{current:1,min:.5,max:1,debounce:200,regress:()=>{const v=h();M&&clearTimeout(M),v.performance.current!==v.performance.min&&R(v.performance.min),M=setTimeout(()=>R(h().performance.max),v.performance.debounce)}},size:{width:0,height:0,top:0,left:0},viewport:{initialDpr:0,dpr:0,width:0,height:0,top:0,left:0,aspect:0,distance:0,factor:0,getCurrentViewport:E},setEvents:v=>d(T=>({...T,events:{...T.events,...v}})),setSize:(v,T,D=0,U=0)=>{const L=h().camera,N={width:v,height:T,top:D,left:U};d(z=>({size:N,viewport:{...z.viewport,...E(L,_,N)}}))},setDpr:v=>d(T=>{const D=f_(v);return{viewport:{...T.viewport,dpr:D,initialDpr:T.viewport.initialDpr||D}}}),setFrameloop:(v="always")=>{const T=h().clock;T.stop(),T.elapsedTime=0,v!=="never"&&(T.start(),T.elapsedTime=0),d(()=>({frameloop:v}))},previousRoot:void 0,internal:{interaction:[],hovered:new Map,subscribers:[],initialClick:[0,0],initialHits:[],capturedMap:new Map,lastEvent:X.createRef(),active:!1,frames:0,priority:0,subscribe:(v,T,D)=>{const U=h().internal;return U.priority=U.priority+(T>0?1:0),U.subscribers.push({ref:v,priority:T,store:D}),U.subscribers=U.subscribers.sort((L,N)=>L.priority-N.priority),()=>{const L=h().internal;L!=null&&L.subscribers&&(L.priority=L.priority-(T>0?1:0),L.subscribers=L.subscribers.filter(N=>N.ref!==v))}}}}}),s=i.getState();let o=s.size,c=s.viewport.dpr,u=s.camera;return i.subscribe(()=>{const{camera:d,size:h,viewport:g,gl:_,set:m}=i.getState();if(h.width!==o.width||h.height!==o.height||g.dpr!==c){o=h,c=g.dpr,h_(d,h),g.dpr>0&&_.setPixelRatio(g.dpr);const E=typeof HTMLCanvasElement<"u"&&_.domElement instanceof HTMLCanvasElement;_.setSize(h.width,h.height,E)}d!==u&&(u=d,m(E=>({viewport:{...E.viewport,...E.viewport.getCurrentViewport(d)}})))}),i.subscribe(d=>e(d)),i};function Jd(){const e=X.useContext(Qd);if(!e)throw new Error("R3F: Hooks can only be used within the Canvas component!");return e}function tn(e=i=>i,a){return Jd()(e,a)}function Pn(e,a=0){const i=Jd(),s=i.getState().internal.subscribe,o=Kd(e);return Po(()=>s(o,a,i),[a,s,i]),null}const iv=new WeakMap,PC=e=>{var a;return typeof e=="function"&&(e==null||(a=e.prototype)==null?void 0:a.constructor)===e};function m_(e,a){return function(i,...s){let o;return PC(i)?(o=iv.get(i),o||(o=new i,iv.set(i,o))):o=i,e&&e(o),Promise.all(s.map(c=>new Promise((u,d)=>o.load(c,h=>{hi(h==null?void 0:h.scene)&&Object.assign(h,bC(h.scene)),u(h)},a,h=>d(new Error(`Could not load ${c}: ${h==null?void 0:h.message}`))))))}}function Na(e,a,i,s){const o=Array.isArray(a)?a:[a],c=lC(m_(i,s),[e,...o],{equal:Mn.equ});return Array.isArray(a)?c:c[0]}Na.preload=function(e,a,i){const s=Array.isArray(a)?a:[a];return cC(m_(i),[e,...s])};Na.clear=function(e,a){const i=Array.isArray(a)?a:[a];return uC([e,...i])};var IC={version:"9.4.2"};function BC(e){const a=mC(e);return a.injectIntoDevTools(),a}const v_=0,Rs={},FC=/^three(?=[A-Z])/,pc=e=>`${e[0].toUpperCase()}${e.slice(1)}`;let HC=0;const zC=e=>typeof e=="function";function Io(e){if(zC(e)){const a=`${HC++}`;return Rs[a]=e,a}else Object.assign(Rs,e)}function g_(e,a){const i=pc(e),s=Rs[i];if(e!=="primitive"&&!s)throw new Error(`R3F: ${i} is not part of the THREE namespace! Did you forget to extend? See: https://docs.pmnd.rs/react-three-fiber/api/objects#using-3rd-party-objects-declaratively`);if(e==="primitive"&&!a.object)throw new Error("R3F: Primitives without 'object' are invalid!");if(a.args!==void 0&&!Array.isArray(a.args))throw new Error("R3F: The args prop must be an array!")}function GC(e,a,i){var s;return e=pc(e)in Rs?e:e.replace(FC,""),g_(e,a),e==="primitive"&&(s=a.object)!=null&&s.__r3f&&delete a.object.__r3f,Ql(a.object,i,e,a)}function VC(e){if(!e.isHidden){var a;e.props.attach&&(a=e.parent)!=null&&a.object?$l(e.parent,e):hi(e.object)&&(e.object.visible=!1),e.isHidden=!0,Ns(e)}}function __(e){if(e.isHidden){var a;e.props.attach&&(a=e.parent)!=null&&a.object?Jl(e.parent,e):hi(e.object)&&e.props.visible!==!1&&(e.object.visible=!0),e.isHidden=!1,Ns(e)}}function $d(e,a,i){const s=a.root.getState();if(!(!e.parent&&e.object!==s.scene)){if(!a.object){var o,c;const u=Rs[pc(a.type)];a.object=(o=a.props.object)!=null?o:new u(...(c=a.props.args)!=null?c:[]),a.object.__r3f=a}if(ma(a.object,a.props),a.props.attach)Jl(e,a);else if(hi(a.object)&&hi(e.object)){const u=e.object.children.indexOf(i==null?void 0:i.object);if(i&&u!==-1){const d=e.object.children.indexOf(a.object);if(d!==-1){e.object.children.splice(d,1);const h=d<u?u-1:u;e.object.children.splice(h,0,a.object)}else a.object.parent=e.object,e.object.children.splice(u,0,a.object),a.object.dispatchEvent({type:"added"}),e.object.dispatchEvent({type:"childadded",child:a.object})}else e.object.add(a.object)}for(const u of a.children)$d(a,u);Ns(a)}}function Ju(e,a){a&&(a.parent=e,e.children.push(a),$d(e,a))}function av(e,a,i){if(!a||!i)return;a.parent=e;const s=e.children.indexOf(i);s!==-1?e.children.splice(s,0,a):e.children.push(a),$d(e,a,i)}function E_(e){if(typeof e.dispose=="function"){const a=()=>{try{e.dispose()}catch{}};typeof IS_REACT_ACT_ENVIRONMENT<"u"?a():$m.unstable_scheduleCallback($m.unstable_IdlePriority,a)}}function cd(e,a,i){if(!a)return;a.parent=null;const s=e.children.indexOf(a);s!==-1&&e.children.splice(s,1),a.props.attach?$l(e,a):hi(a.object)&&hi(e.object)&&(e.object.remove(a.object),NC(c_(a),a.object));const o=a.props.dispose!==null&&i!==!1;for(let c=a.children.length-1;c>=0;c--){const u=a.children[c];cd(a,u,o)}a.children.length=0,delete a.object.__r3f,o&&a.type!=="primitive"&&a.object.type!=="Scene"&&E_(a.object),i===void 0&&Ns(a)}function XC(e,a){for(const i of[e,e.alternate])if(i!==null)if(typeof i.ref=="function"){i.refCleanup==null||i.refCleanup();const s=i.ref(a);typeof s=="function"&&(i.refCleanup=s)}else i.ref&&(i.ref.current=a)}const Hl=[];function WC(){for(const[i]of Hl){const s=i.parent;if(s){i.props.attach?$l(s,i):hi(i.object)&&hi(s.object)&&s.object.remove(i.object);for(const o of i.children)o.props.attach?$l(i,o):hi(o.object)&&hi(i.object)&&i.object.remove(o.object)}i.isHidden&&__(i),i.object.__r3f&&delete i.object.__r3f,i.type!=="primitive"&&E_(i.object)}for(const[i,s,o]of Hl){i.props=s;const c=i.parent;if(c){var e,a;const u=Rs[pc(i.type)];i.object=(e=i.props.object)!=null?e:new u(...(a=i.props.args)!=null?a:[]),i.object.__r3f=i,XC(o,i.object),ma(i.object,i.props),i.props.attach?Jl(c,i):hi(i.object)&&hi(c.object)&&c.object.add(i.object);for(const d of i.children)d.props.attach?Jl(i,d):hi(d.object)&&hi(i.object)&&i.object.add(d.object);Ns(i)}}Hl.length=0}const $u=()=>{},rv={};let Tl=v_;const kC=0,jC=4,ec=BC({isPrimaryRenderer:!1,warnsIfNotActing:!1,supportsMutation:!0,supportsPersistence:!1,supportsHydration:!1,createInstance:GC,removeChild:cd,appendChild:Ju,appendInitialChild:Ju,insertBefore:av,appendChildToContainer(e,a){const i=e.getState().scene.__r3f;!a||!i||Ju(i,a)},removeChildFromContainer(e,a){const i=e.getState().scene.__r3f;!a||!i||cd(i,a)},insertInContainerBefore(e,a,i){const s=e.getState().scene.__r3f;!a||!i||!s||av(s,a,i)},getRootHostContext:()=>rv,getChildHostContext:()=>rv,commitUpdate(e,a,i,s,o){var c,u,d;g_(a,s);let h=!1;if((e.type==="primitive"&&i.object!==s.object||((c=s.args)==null?void 0:c.length)!==((u=i.args)==null?void 0:u.length)||(d=s.args)!=null&&d.some((_,m)=>{var E;return _!==((E=i.args)==null?void 0:E[m])}))&&(h=!0),h)Hl.push([e,{...s},o]);else{const _=UC(e,s);Object.keys(_).length&&(Object.assign(e.props,_),ma(e.object,_))}(o.sibling===null||(o.flags&jC)===kC)&&WC()},finalizeInitialChildren:()=>!1,commitMount(){},getPublicInstance:e=>e==null?void 0:e.object,prepareForCommit:()=>null,preparePortalMount:e=>Ql(e.getState().scene,e,"",{}),resetAfterCommit:()=>{},shouldSetTextContent:()=>!1,clearContainer:()=>!1,hideInstance:VC,unhideInstance:__,createTextInstance:$u,hideTextInstance:$u,unhideTextInstance:$u,scheduleTimeout:typeof setTimeout=="function"?setTimeout:void 0,cancelTimeout:typeof clearTimeout=="function"?clearTimeout:void 0,noTimeout:-1,getInstanceFromNode:()=>null,beforeActiveInstanceBlur(){},afterActiveInstanceBlur(){},detachDeletedInstance(){},prepareScopeUpdate(){},getInstanceFromScope:()=>null,shouldAttemptEagerTransition:()=>!1,trackSchedulerEvent:()=>{},resolveEventType:()=>null,resolveEventTimeStamp:()=>-1.1,requestPostPaintCallback(){},maySuspendCommit:()=>!1,preloadInstance:()=>!0,startSuspendingCommit(){},suspendInstance(){},waitForCommitToBeReady:()=>null,NotPendingTransition:null,HostTransitionContext:X.createContext(null),setCurrentUpdatePriority(e){Tl=e},getCurrentUpdatePriority(){return Tl},resolveUpdatePriority(){var e;if(Tl!==v_)return Tl;switch(typeof window<"u"&&((e=window.event)==null?void 0:e.type)){case"click":case"contextmenu":case"dblclick":case"pointercancel":case"pointerdown":case"pointerup":return Fl.DiscreteEventPriority;case"pointermove":case"pointerout":case"pointerover":case"pointerenter":case"pointerleave":case"wheel":return Fl.ContinuousEventPriority;default:return Fl.DefaultEventPriority}},resetFormInstance(){},rendererPackageName:"@react-three/fiber",rendererVersion:IC.version}),Hr=new Map,vs={objects:"shallow",strict:!1};function YC(e,a){if(!a&&typeof HTMLCanvasElement<"u"&&e instanceof HTMLCanvasElement&&e.parentElement){const{width:i,height:s,top:o,left:c}=e.parentElement.getBoundingClientRect();return{width:i,height:s,top:o,left:c}}else if(!a&&typeof OffscreenCanvas<"u"&&e instanceof OffscreenCanvas)return{width:e.width,height:e.height,top:0,left:0};return{width:0,height:0,top:0,left:0,...a}}function qC(e){const a=Hr.get(e),i=a==null?void 0:a.fiber,s=a==null?void 0:a.store;a&&console.warn("R3F.createRoot should only be called once!");const o=typeof reportError=="function"?reportError:console.error,c=s||OC(dd,ov),u=i||ec.createContainer(c,Fl.ConcurrentRoot,null,!1,null,"",o,o,o,null);a||Hr.set(e,{fiber:u,store:c});let d,h,g=!1,_=null;return{async configure(m={}){let E;_=new Promise(_e=>E=_e);let{gl:M,size:R,scene:C,events:S,onCreated:v,shadows:T=!1,linear:D=!1,flat:U=!1,legacy:L=!1,orthographic:N=!1,frameloop:z="always",dpr:P=[1,2],performance:x,raycaster:y,camera:B,onPointerMissed:Z}=m,j=c.getState(),W=j.gl;if(!j.gl){const _e={canvas:e,powerPreference:"high-performance",antialias:!0,alpha:!0},Me=typeof M=="function"?await M(_e):M;nv(Me)?W=Me:W=new Yd({..._e,...M}),j.set({gl:W})}let k=j.raycaster;k||j.set({raycaster:k=new uc});const{params:G,...q}=y||{};if(Mn.equ(q,k,vs)||ma(k,{...q}),Mn.equ(G,k.params,vs)||ma(k,{params:{...k.params,...G}}),!j.camera||j.camera===h&&!Mn.equ(h,B,vs)){h=B;const _e=B==null?void 0:B.isCamera,Me=_e?B:N?new ar(0,0,0,0,.1,1e3):new va(75,0,.1,1e3);_e||(Me.position.z=5,B&&(ma(Me,B),Me.manual||("aspect"in B||"left"in B||"right"in B||"bottom"in B||"top"in B)&&(Me.manual=!0,Me.updateProjectionMatrix())),!j.camera&&!(B!=null&&B.rotation)&&Me.lookAt(0,0,0)),j.set({camera:Me}),k.camera=Me}if(!j.scene){let _e;C!=null&&C.isScene?(_e=C,Ql(_e,c,"",{})):(_e=new As,Ql(_e,c,"",{}),C&&ma(_e,C)),j.set({scene:_e})}S&&!j.events.handlers&&j.set({events:S(c)});const re=YC(e,R);if(Mn.equ(re,j.size,vs)||j.setSize(re.width,re.height,re.top,re.left),P&&j.viewport.dpr!==f_(P)&&j.setDpr(P),j.frameloop!==z&&j.setFrameloop(z),j.onPointerMissed||j.set({onPointerMissed:Z}),x&&!Mn.equ(x,j.performance,vs)&&j.set(_e=>({performance:{..._e.performance,...x}})),!j.xr){var fe;const _e=(we,gt)=>{const ce=c.getState();ce.frameloop!=="never"&&ov(we,!0,ce,gt)},Me=()=>{const we=c.getState();we.gl.xr.enabled=we.gl.xr.isPresenting,we.gl.xr.setAnimationLoop(we.gl.xr.isPresenting?_e:null),we.gl.xr.isPresenting||dd(we)},Ne={connect(){const we=c.getState().gl;we.xr.addEventListener("sessionstart",Me),we.xr.addEventListener("sessionend",Me)},disconnect(){const we=c.getState().gl;we.xr.removeEventListener("sessionstart",Me),we.xr.removeEventListener("sessionend",Me)}};typeof((fe=W.xr)==null?void 0:fe.addEventListener)=="function"&&Ne.connect(),j.set({xr:Ne})}if(W.shadowMap){const _e=W.shadowMap.enabled,Me=W.shadowMap.type;if(W.shadowMap.enabled=!!T,Mn.boo(T))W.shadowMap.type=vo;else if(Mn.str(T)){var pe;const Ne={basic:Fg,percentage:Ms,soft:vo,variance:Ur};W.shadowMap.type=(pe=Ne[T])!=null?pe:vo}else Mn.obj(T)&&Object.assign(W.shadowMap,T);(_e!==W.shadowMap.enabled||Me!==W.shadowMap.type)&&(W.shadowMap.needsUpdate=!0)}return Rn.enabled=!L,g||(W.outputColorSpace=D?oa:Cn,W.toneMapping=U?Li:cc),j.legacy!==L&&j.set(()=>({legacy:L})),j.linear!==D&&j.set(()=>({linear:D})),j.flat!==U&&j.set(()=>({flat:U})),M&&!Mn.fun(M)&&!nv(M)&&!Mn.equ(M,W,vs)&&ma(W,M),d=v,g=!0,E(),this},render(m){return!g&&!_&&this.configure(),_.then(()=>{ec.updateContainer(F.jsx(ZC,{store:c,children:m,onCreated:d,rootElement:e}),u,null,()=>{})}),c},unmount(){S_(e)}}}function ZC({store:e,children:a,onCreated:i,rootElement:s}){return Po(()=>{const o=e.getState();o.set(c=>({internal:{...c.internal,active:!0}})),i&&i(o),e.getState().events.connected||o.events.connect==null||o.events.connect(s)},[]),F.jsx(Qd.Provider,{value:e,children:a})}function S_(e,a){const i=Hr.get(e),s=i==null?void 0:i.fiber;if(s){const o=i==null?void 0:i.store.getState();o&&(o.internal.active=!1),ec.updateContainer(null,s,null,()=>{o&&setTimeout(()=>{try{var c,u,d,h;o.events.disconnect==null||o.events.disconnect(),(c=o.gl)==null||(u=c.renderLists)==null||u.dispose==null||u.dispose(),(d=o.gl)==null||d.forceContextLoss==null||d.forceContextLoss(),(h=o.gl)!=null&&h.xr&&o.xr.disconnect(),AC(o.scene),Hr.delete(e)}catch{}},500)})}}function KC(e,a,i){return F.jsx(QC,{children:e,container:a,state:i})}function QC({state:e={},children:a,container:i}){const{events:s,size:o,...c}=e,u=Jd(),[d]=X.useState(()=>new uc),[h]=X.useState(()=>new Xt),g=Kd((m,E)=>{let M;if(E.camera&&o){const R=E.camera;M=m.viewport.getCurrentViewport(R,new et,o),R!==m.camera&&h_(R,o)}return{...m,...E,scene:i,raycaster:d,pointer:h,mouse:h,previousRoot:u,events:{...m.events,...E.events,...s},size:{...m.size,...o},viewport:{...m.viewport,...M},setEvents:R=>E.set(C=>({...C,events:{...C.events,...R}}))}}),_=X.useMemo(()=>{const m=n_((M,R)=>({...c,set:M,get:R})),E=M=>m.setState(R=>g.current(M,R));return E(u.getState()),u.subscribe(E),m},[u,i]);return F.jsx(F.Fragment,{children:ec.createPortal(F.jsx(Qd.Provider,{value:_,children:a}),_,null)})}const JC=new Set,$C=new Set,e2=new Set;function ef(e,a){if(e.size)for(const{callback:i}of e.values())i(a)}function Eo(e,a){switch(e){case"before":return ef(JC,a);case"after":return ef($C,a);case"tail":return ef(e2,a)}}let tf,nf;function ud(e,a,i){let s=a.clock.getDelta();a.frameloop==="never"&&typeof e=="number"&&(s=e-a.clock.elapsedTime,a.clock.oldTime=a.clock.elapsedTime,a.clock.elapsedTime=e),tf=a.internal.subscribers;for(let o=0;o<tf.length;o++)nf=tf[o],nf.ref.current(nf.store.getState(),s,i);return!a.internal.priority&&a.gl.render&&a.gl.render(a.scene,a.camera),a.internal.frames=Math.max(0,a.internal.frames-1),a.frameloop==="always"?1:a.internal.frames}let tc=!1,fd=!1,af,sv,gs;function x_(e){sv=requestAnimationFrame(x_),tc=!0,af=0,Eo("before",e),fd=!0;for(const i of Hr.values()){var a;gs=i.store.getState(),gs.internal.active&&(gs.frameloop==="always"||gs.internal.frames>0)&&!((a=gs.gl.xr)!=null&&a.isPresenting)&&(af+=ud(e,gs))}if(fd=!1,Eo("after",e),af===0)return Eo("tail",e),tc=!1,cancelAnimationFrame(sv)}function dd(e,a=1){var i;if(!e)return Hr.forEach(s=>dd(s.store.getState(),a));(i=e.gl.xr)!=null&&i.isPresenting||!e.internal.active||e.frameloop==="never"||(a>1?e.internal.frames=Math.min(60,e.internal.frames+a):fd?e.internal.frames=2:e.internal.frames=1,tc||(tc=!0,requestAnimationFrame(x_)))}function ov(e,a=!0,i,s){if(a&&Eo("before",e),i)ud(e,i,s);else for(const o of Hr.values())ud(e,o.store.getState());a&&Eo("after",e)}const rf={onClick:["click",!1],onContextMenu:["contextmenu",!1],onDoubleClick:["dblclick",!1],onWheel:["wheel",!0],onPointerDown:["pointerdown",!0],onPointerUp:["pointerup",!0],onPointerLeave:["pointerleave",!0],onPointerMove:["pointermove",!0],onPointerCancel:["pointercancel",!0],onLostPointerCapture:["lostpointercapture",!0]};function t2(e){const{handlePointer:a}=LC(e);return{priority:1,enabled:!0,compute(i,s,o){s.pointer.set(i.offsetX/s.size.width*2-1,-(i.offsetY/s.size.height)*2+1),s.raycaster.setFromCamera(s.pointer,s.camera)},connected:void 0,handlers:Object.keys(rf).reduce((i,s)=>({...i,[s]:a(s)}),{}),update:()=>{var i;const{events:s,internal:o}=e.getState();(i=o.lastEvent)!=null&&i.current&&s.handlers&&s.handlers.onPointerMove(o.lastEvent.current)},connect:i=>{const{set:s,events:o}=e.getState();if(o.disconnect==null||o.disconnect(),s(c=>({events:{...c.events,connected:i}})),o.handlers)for(const c in o.handlers){const u=o.handlers[c],[d,h]=rf[c];i.addEventListener(d,u,{passive:h})}},disconnect:()=>{const{set:i,events:s}=e.getState();if(s.connected){if(s.handlers)for(const o in s.handlers){const c=s.handlers[o],[u]=rf[o];s.connected.removeEventListener(u,c)}i(o=>({events:{...o.events,connected:void 0}}))}}}}function lv(e,a){let i;return(...s)=>{window.clearTimeout(i),i=window.setTimeout(()=>e(...s),a)}}function n2({debounce:e,scroll:a,polyfill:i,offsetSize:s}={debounce:0,scroll:!1,offsetSize:!1}){const o=i||(typeof window>"u"?class{}:window.ResizeObserver);if(!o)throw new Error("This browser does not support ResizeObserver out of the box. See: https://github.com/react-spring/react-use-measure/#resize-observer-polyfills");const[c,u]=X.useState({left:0,top:0,width:0,height:0,bottom:0,right:0,x:0,y:0}),d=X.useRef({element:null,scrollContainers:null,resizeObserver:null,lastBounds:c,orientationHandler:null}),h=e?typeof e=="number"?e:e.scroll:null,g=e?typeof e=="number"?e:e.resize:null,_=X.useRef(!1);X.useEffect(()=>(_.current=!0,()=>void(_.current=!1)));const[m,E,M]=X.useMemo(()=>{const v=()=>{if(!d.current.element)return;const{left:T,top:D,width:U,height:L,bottom:N,right:z,x:P,y:x}=d.current.element.getBoundingClientRect(),y={left:T,top:D,width:U,height:L,bottom:N,right:z,x:P,y:x};d.current.element instanceof HTMLElement&&s&&(y.height=d.current.element.offsetHeight,y.width=d.current.element.offsetWidth),Object.freeze(y),_.current&&!s2(d.current.lastBounds,y)&&u(d.current.lastBounds=y)};return[v,g?lv(v,g):v,h?lv(v,h):v]},[u,s,h,g]);function R(){d.current.scrollContainers&&(d.current.scrollContainers.forEach(v=>v.removeEventListener("scroll",M,!0)),d.current.scrollContainers=null),d.current.resizeObserver&&(d.current.resizeObserver.disconnect(),d.current.resizeObserver=null),d.current.orientationHandler&&("orientation"in screen&&"removeEventListener"in screen.orientation?screen.orientation.removeEventListener("change",d.current.orientationHandler):"onorientationchange"in window&&window.removeEventListener("orientationchange",d.current.orientationHandler))}function C(){d.current.element&&(d.current.resizeObserver=new o(M),d.current.resizeObserver.observe(d.current.element),a&&d.current.scrollContainers&&d.current.scrollContainers.forEach(v=>v.addEventListener("scroll",M,{capture:!0,passive:!0})),d.current.orientationHandler=()=>{M()},"orientation"in screen&&"addEventListener"in screen.orientation?screen.orientation.addEventListener("change",d.current.orientationHandler):"onorientationchange"in window&&window.addEventListener("orientationchange",d.current.orientationHandler))}const S=v=>{!v||v===d.current.element||(R(),d.current.element=v,d.current.scrollContainers=T_(v),C())};return a2(M,!!a),i2(E),X.useEffect(()=>{R(),C()},[a,M,E]),X.useEffect(()=>R,[]),[S,c,m]}function i2(e){X.useEffect(()=>{const a=e;return window.addEventListener("resize",a),()=>void window.removeEventListener("resize",a)},[e])}function a2(e,a){X.useEffect(()=>{if(a){const i=e;return window.addEventListener("scroll",i,{capture:!0,passive:!0}),()=>void window.removeEventListener("scroll",i,!0)}},[e,a])}function T_(e){const a=[];if(!e||e===document.body)return a;const{overflow:i,overflowX:s,overflowY:o}=window.getComputedStyle(e);return[i,s,o].some(c=>c==="auto"||c==="scroll")&&a.push(e),[...a,...T_(e.parentElement)]}const r2=["x","y","top","bottom","left","right","width","height"],s2=(e,a)=>r2.every(i=>e[i]===a[i]);function o2({ref:e,children:a,fallback:i,resize:s,style:o,gl:c,events:u=t2,eventSource:d,eventPrefix:h,shadows:g,linear:_,flat:m,legacy:E,orthographic:M,frameloop:R,dpr:C,performance:S,raycaster:v,camera:T,scene:D,onPointerMissed:U,onCreated:L,...N}){X.useMemo(()=>Io(ZR),[]);const z=TC(),[P,x]=n2({scroll:!0,debounce:{scroll:50,resize:0},...s}),y=X.useRef(null),B=X.useRef(null);X.useImperativeHandle(e,()=>y.current);const Z=Kd(U),[j,W]=X.useState(!1),[k,G]=X.useState(!1);if(j)throw j;if(k)throw k;const q=X.useRef(null);Po(()=>{const fe=y.current;if(x.width>0&&x.height>0&&fe){q.current||(q.current=qC(fe));async function pe(){await q.current.configure({gl:c,scene:D,events:u,shadows:g,linear:_,flat:m,legacy:E,orthographic:M,frameloop:R,dpr:C,performance:S,raycaster:v,camera:T,size:x,onPointerMissed:(..._e)=>Z.current==null?void 0:Z.current(..._e),onCreated:_e=>{_e.events.connect==null||_e.events.connect(d?SC(d)?d.current:d:B.current),h&&_e.setEvents({compute:(Me,Ne)=>{const we=Me[h+"X"],gt=Me[h+"Y"];Ne.pointer.set(we/Ne.size.width*2-1,-(gt/Ne.size.height)*2+1),Ne.raycaster.setFromCamera(Ne.pointer,Ne.camera)}}),L==null||L(_e)}}),q.current.render(F.jsx(z,{children:F.jsx(yC,{set:G,children:F.jsx(X.Suspense,{fallback:F.jsx(MC,{set:W}),children:a??null})})}))}pe()}}),X.useEffect(()=>{const fe=y.current;if(fe)return()=>S_(fe)},[]);const re=d?"none":"auto";return F.jsx("div",{ref:B,style:{position:"relative",width:"100%",height:"100%",overflow:"hidden",pointerEvents:re,...o},...N,children:F.jsx("div",{ref:P,style:{width:"100%",height:"100%"},children:F.jsx("canvas",{ref:y,style:{display:"block"},children:i})})})}function l2(e){return F.jsx(o_,{children:F.jsx(o2,{...e})})}function Cs(){return Cs=Object.assign?Object.assign.bind():function(e){for(var a=1;a<arguments.length;a++){var i=arguments[a];for(var s in i)({}).hasOwnProperty.call(i,s)&&(e[s]=i[s])}return e},Cs.apply(null,arguments)}const Bo=new et,eh=new et,c2=new et,cv=new Xt;function u2(e,a,i){const s=Bo.setFromMatrixPosition(e.matrixWorld);s.project(a);const o=i.width/2,c=i.height/2;return[s.x*o+o,-(s.y*c)+c]}function f2(e,a){const i=Bo.setFromMatrixPosition(e.matrixWorld),s=eh.setFromMatrixPosition(a.matrixWorld),o=i.sub(s),c=a.getWorldDirection(c2);return o.angleTo(c)>Math.PI/2}function d2(e,a,i,s){const o=Bo.setFromMatrixPosition(e.matrixWorld),c=o.clone();c.project(a),cv.set(c.x,c.y),i.setFromCamera(cv,a);const u=i.intersectObjects(s,!0);if(u.length){const d=u[0].distance;return o.distanceTo(i.ray.origin)<d}return!0}function h2(e,a){if(a instanceof ar)return a.zoom;if(a instanceof va){const i=Bo.setFromMatrixPosition(e.matrixWorld),s=eh.setFromMatrixPosition(a.matrixWorld),o=a.fov*Math.PI/180,c=i.distanceTo(s);return 1/(2*Math.tan(o/2)*c)}else return 1}function p2(e,a,i){if(a instanceof va||a instanceof ar){const s=Bo.setFromMatrixPosition(e.matrixWorld),o=eh.setFromMatrixPosition(a.matrixWorld),c=s.distanceTo(o),u=(i[1]-i[0])/(a.far-a.near),d=i[1]-u*a.far;return Math.round(u*c+d)}}const hd=e=>Math.abs(e)<1e-10?0:e;function M_(e,a,i=""){let s="matrix3d(";for(let o=0;o!==16;o++)s+=hd(a[o]*e.elements[o])+(o!==15?",":")");return i+s}const m2=(e=>a=>M_(a,e))([1,-1,1,1,1,-1,1,1,1,-1,1,1,1,-1,1,1]),v2=(e=>(a,i)=>M_(a,e(i),"translate(-50%,-50%)"))(e=>[1/e,1/e,1/e,1,-1/e,-1/e,-1/e,-1,1/e,1/e,1/e,1,1,1,1,1]);function g2(e){return e&&typeof e=="object"&&"current"in e}const y_=X.forwardRef(({children:e,eps:a=.001,style:i,className:s,prepend:o,center:c,fullscreen:u,portal:d,distanceFactor:h,sprite:g=!1,transform:_=!1,occlude:m,onOcclude:E,castShadow:M,receiveShadow:R,material:C,geometry:S,zIndexRange:v=[16777271,0],calculatePosition:T=u2,as:D="div",wrapperClass:U,pointerEvents:L="auto",...N},z)=>{const{gl:P,camera:x,scene:y,size:B,raycaster:Z,events:j,viewport:W}=tn(),[k]=X.useState(()=>document.createElement(D)),G=X.useRef(null),q=X.useRef(null),re=X.useRef(0),fe=X.useRef([0,0]),pe=X.useRef(null),_e=X.useRef(null),Me=(d==null?void 0:d.current)||j.connected||P.domElement.parentNode,Ne=X.useRef(null),we=X.useRef(!1),gt=X.useMemo(()=>m&&m!=="blending"||Array.isArray(m)&&m.length&&g2(m[0]),[m]);X.useLayoutEffect(()=>{const Ze=P.domElement;m&&m==="blending"?(Ze.style.zIndex=`${Math.floor(v[0]/2)}`,Ze.style.position="absolute",Ze.style.pointerEvents="none"):(Ze.style.zIndex=null,Ze.style.position=null,Ze.style.pointerEvents=null)},[m]),X.useLayoutEffect(()=>{if(q.current){const Ze=G.current=eS.createRoot(k);if(y.updateMatrixWorld(),_)k.style.cssText="position:absolute;top:0;left:0;pointer-events:none;overflow:hidden;";else{const at=T(q.current,x,B);k.style.cssText=`position:absolute;top:0;left:0;transform:translate3d(${at[0]}px,${at[1]}px,0);transform-origin:0 0;`}return Me&&(o?Me.prepend(k):Me.appendChild(k)),()=>{Me&&Me.removeChild(k),Ze.unmount()}}},[Me,_]),X.useLayoutEffect(()=>{U&&(k.className=U)},[U]);const ce=X.useMemo(()=>_?{position:"absolute",top:0,left:0,width:B.width,height:B.height,transformStyle:"preserve-3d",pointerEvents:"none"}:{position:"absolute",transform:c?"translate3d(-50%,-50%,0)":"none",...u&&{top:-B.height/2,left:-B.width/2,width:B.width,height:B.height},...i},[i,c,u,B,_]),xe=X.useMemo(()=>({position:"absolute",pointerEvents:L}),[L]);X.useLayoutEffect(()=>{if(we.current=!1,_){var Ze;(Ze=G.current)==null||Ze.render(X.createElement("div",{ref:pe,style:ce},X.createElement("div",{ref:_e,style:xe},X.createElement("div",{ref:z,className:s,style:i,children:e}))))}else{var at;(at=G.current)==null||at.render(X.createElement("div",{ref:z,style:ce,className:s,children:e}))}});const Ge=X.useRef(!0);Pn(Ze=>{if(q.current){x.updateMatrixWorld(),q.current.updateWorldMatrix(!0,!1);const at=_?fe.current:T(q.current,x,B);if(_||Math.abs(re.current-x.zoom)>a||Math.abs(fe.current[0]-at[0])>a||Math.abs(fe.current[1]-at[1])>a){const Wt=f2(q.current,x);let _t=!1;gt&&(Array.isArray(m)?_t=m.map(Pt=>Pt.current):m!=="blending"&&(_t=[y]));const Ct=Ge.current;if(_t){const Pt=d2(q.current,x,Z,_t);Ge.current=Pt&&!Wt}else Ge.current=!Wt;Ct!==Ge.current&&(E?E(!Ge.current):k.style.display=Ge.current?"block":"none");const Nt=Math.floor(v[0]/2),Tt=m?gt?[v[0],Nt]:[Nt-1,0]:v;if(k.style.zIndex=`${p2(q.current,x,Tt)}`,_){const[Pt,Q]=[B.width/2,B.height/2],$t=x.projectionMatrix.elements[5]*Q,{isOrthographicCamera:bt,top:Ft,left:ot,bottom:H,right:A}=x,te=m2(x.matrixWorldInverse),ge=bt?`scale(${$t})translate(${hd(-(A+ot)/2)}px,${hd((Ft+H)/2)}px)`:`translateZ(${$t}px)`;let Ee=q.current.matrixWorld;g&&(Ee=x.matrixWorldInverse.clone().transpose().copyPosition(Ee).scale(q.current.scale),Ee.elements[3]=Ee.elements[7]=Ee.elements[11]=0,Ee.elements[15]=1),k.style.width=B.width+"px",k.style.height=B.height+"px",k.style.perspective=bt?"":`${$t}px`,pe.current&&_e.current&&(pe.current.style.transform=`${ge}${te}translate(${Pt}px,${Q}px)`,_e.current.style.transform=v2(Ee,1/((h||10)/400)))}else{const Pt=h===void 0?1:h2(q.current,x)*h;k.style.transform=`translate3d(${at[0]}px,${at[1]}px,0) scale(${Pt})`}fe.current=at,re.current=x.zoom}}if(!gt&&Ne.current&&!we.current)if(_){if(pe.current){const at=pe.current.children[0];if(at!=null&&at.clientWidth&&at!=null&&at.clientHeight){const{isOrthographicCamera:Wt}=x;if(Wt||S)N.scale&&(Array.isArray(N.scale)?N.scale instanceof et?Ne.current.scale.copy(N.scale.clone().divideScalar(1)):Ne.current.scale.set(1/N.scale[0],1/N.scale[1],1/N.scale[2]):Ne.current.scale.setScalar(1/N.scale));else{const _t=(h||10)/400,Ct=at.clientWidth*_t,Nt=at.clientHeight*_t;Ne.current.scale.set(Ct,Nt,1)}we.current=!0}}}else{const at=k.children[0];if(at!=null&&at.clientWidth&&at!=null&&at.clientHeight){const Wt=1/W.factor,_t=at.clientWidth*Wt,Ct=at.clientHeight*Wt;Ne.current.scale.set(_t,Ct,1),we.current=!0}Ne.current.lookAt(Ze.camera.position)}});const St=X.useMemo(()=>({vertexShader:_?void 0:`
          /*
            This shader is from the THREE's SpriteMaterial.
            We need to turn the backing plane into a Sprite
            (make it always face the camera) if "transfrom"
            is false.
          */
          #include <common>

          void main() {
            vec2 center = vec2(0., 1.);
            float rotation = 0.0;

            // This is somewhat arbitrary, but it seems to work well
            // Need to figure out how to derive this dynamically if it even matters
            float size = 0.03;

            vec4 mvPosition = modelViewMatrix * vec4( 0.0, 0.0, 0.0, 1.0 );
            vec2 scale;
            scale.x = length( vec3( modelMatrix[ 0 ].x, modelMatrix[ 0 ].y, modelMatrix[ 0 ].z ) );
            scale.y = length( vec3( modelMatrix[ 1 ].x, modelMatrix[ 1 ].y, modelMatrix[ 1 ].z ) );

            bool isPerspective = isPerspectiveMatrix( projectionMatrix );
            if ( isPerspective ) scale *= - mvPosition.z;

            vec2 alignedPosition = ( position.xy - ( center - vec2( 0.5 ) ) ) * scale * size;
            vec2 rotatedPosition;
            rotatedPosition.x = cos( rotation ) * alignedPosition.x - sin( rotation ) * alignedPosition.y;
            rotatedPosition.y = sin( rotation ) * alignedPosition.x + cos( rotation ) * alignedPosition.y;
            mvPosition.xy += rotatedPosition;

            gl_Position = projectionMatrix * mvPosition;
          }
      `,fragmentShader:`
        void main() {
          gl_FragColor = vec4(0.0, 0.0, 0.0, 0.0);
        }
      `}),[_]);return X.createElement("group",Cs({},N,{ref:q}),m&&!gt&&X.createElement("mesh",{castShadow:M,receiveShadow:R,ref:Ne},S||X.createElement("planeGeometry",null),C||X.createElement("shaderMaterial",{side:ei,vertexShader:St.vertexShader,fragmentShader:St.fragmentShader})))}),b_=parseInt(Us.replace(/\D+/g,""));var ji=Uint8Array,nr=Uint16Array,pd=Uint32Array,A_=new ji([0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0,0,0,0]),R_=new ji([0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13,0,0]),_2=new ji([16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15]),C_=function(e,a){for(var i=new nr(31),s=0;s<31;++s)i[s]=a+=1<<e[s-1];for(var o=new pd(i[30]),s=1;s<30;++s)for(var c=i[s];c<i[s+1];++c)o[c]=c-i[s]<<5|s;return[i,o]},U_=C_(A_,2),D_=U_[0],E2=U_[1];D_[28]=258,E2[258]=28;var S2=C_(R_,0),x2=S2[0],md=new nr(32768);for(var Sn=0;Sn<32768;++Sn){var Za=(Sn&43690)>>>1|(Sn&21845)<<1;Za=(Za&52428)>>>2|(Za&13107)<<2,Za=(Za&61680)>>>4|(Za&3855)<<4,md[Sn]=((Za&65280)>>>8|(Za&255)<<8)>>>1}var So=(function(e,a,i){for(var s=e.length,o=0,c=new nr(a);o<s;++o)++c[e[o]-1];var u=new nr(a);for(o=0;o<a;++o)u[o]=u[o-1]+c[o-1]<<1;var d;if(i){d=new nr(1<<a);var h=15-a;for(o=0;o<s;++o)if(e[o])for(var g=o<<4|e[o],_=a-e[o],m=u[e[o]-1]++<<_,E=m|(1<<_)-1;m<=E;++m)d[md[m]>>>h]=g}else for(d=new nr(s),o=0;o<s;++o)e[o]&&(d[o]=md[u[e[o]-1]++]>>>15-e[o]);return d}),Fo=new ji(288);for(var Sn=0;Sn<144;++Sn)Fo[Sn]=8;for(var Sn=144;Sn<256;++Sn)Fo[Sn]=9;for(var Sn=256;Sn<280;++Sn)Fo[Sn]=7;for(var Sn=280;Sn<288;++Sn)Fo[Sn]=8;var w_=new ji(32);for(var Sn=0;Sn<32;++Sn)w_[Sn]=5;var T2=So(Fo,9,1),M2=So(w_,5,1),sf=function(e){for(var a=e[0],i=1;i<e.length;++i)e[i]>a&&(a=e[i]);return a},ia=function(e,a,i){var s=a/8|0;return(e[s]|e[s+1]<<8)>>(a&7)&i},of=function(e,a){var i=a/8|0;return(e[i]|e[i+1]<<8|e[i+2]<<16)>>(a&7)},y2=function(e){return(e/8|0)+(e&7&&1)},b2=function(e,a,i){(i==null||i>e.length)&&(i=e.length);var s=new(e instanceof nr?nr:e instanceof pd?pd:ji)(i-a);return s.set(e.subarray(a,i)),s},A2=function(e,a,i){var s=e.length;if(!s||i&&!i.l&&s<5)return a||new ji(0);var o=!a||i,c=!i||i.i;i||(i={}),a||(a=new ji(s*3));var u=function(ce){var xe=a.length;if(ce>xe){var Ge=new ji(Math.max(xe*2,ce));Ge.set(a),a=Ge}},d=i.f||0,h=i.p||0,g=i.b||0,_=i.l,m=i.d,E=i.m,M=i.n,R=s*8;do{if(!_){i.f=d=ia(e,h,1);var C=ia(e,h+1,3);if(h+=3,C)if(C==1)_=T2,m=M2,E=9,M=5;else if(C==2){var D=ia(e,h,31)+257,U=ia(e,h+10,15)+4,L=D+ia(e,h+5,31)+1;h+=14;for(var N=new ji(L),z=new ji(19),P=0;P<U;++P)z[_2[P]]=ia(e,h+P*3,7);h+=U*3;for(var x=sf(z),y=(1<<x)-1,B=So(z,x,1),P=0;P<L;){var Z=B[ia(e,h,y)];h+=Z&15;var S=Z>>>4;if(S<16)N[P++]=S;else{var j=0,W=0;for(S==16?(W=3+ia(e,h,3),h+=2,j=N[P-1]):S==17?(W=3+ia(e,h,7),h+=3):S==18&&(W=11+ia(e,h,127),h+=7);W--;)N[P++]=j}}var k=N.subarray(0,D),G=N.subarray(D);E=sf(k),M=sf(G),_=So(k,E,1),m=So(G,M,1)}else throw"invalid block type";else{var S=y2(h)+4,v=e[S-4]|e[S-3]<<8,T=S+v;if(T>s){if(c)throw"unexpected EOF";break}o&&u(g+v),a.set(e.subarray(S,T),g),i.b=g+=v,i.p=h=T*8;continue}if(h>R){if(c)throw"unexpected EOF";break}}o&&u(g+131072);for(var q=(1<<E)-1,re=(1<<M)-1,fe=h;;fe=h){var j=_[of(e,h)&q],pe=j>>>4;if(h+=j&15,h>R){if(c)throw"unexpected EOF";break}if(!j)throw"invalid length/literal";if(pe<256)a[g++]=pe;else if(pe==256){fe=h,_=null;break}else{var _e=pe-254;if(pe>264){var P=pe-257,Me=A_[P];_e=ia(e,h,(1<<Me)-1)+D_[P],h+=Me}var Ne=m[of(e,h)&re],we=Ne>>>4;if(!Ne)throw"invalid distance";h+=Ne&15;var G=x2[we];if(we>3){var Me=R_[we];G+=of(e,h)&(1<<Me)-1,h+=Me}if(h>R){if(c)throw"unexpected EOF";break}o&&u(g+131072);for(var gt=g+_e;g<gt;g+=4)a[g]=a[g-G],a[g+1]=a[g+1-G],a[g+2]=a[g+2-G],a[g+3]=a[g+3-G];g=gt}}i.l=_,i.p=fe,i.b=g,_&&(d=1,i.m=E,i.d=m,i.n=M)}while(!d);return g==a.length?a:b2(a,0,g)},R2=new ji(0),C2=function(e){if((e[0]&15)!=8||e[0]>>>4>7||(e[0]<<8|e[1])%31)throw"invalid zlib data";if(e[1]&32)throw"invalid zlib data: preset dictionaries not supported"};function Ml(e,a){return A2((C2(e),e.subarray(2,-4)),a)}var U2=typeof TextDecoder<"u"&&new TextDecoder,D2=0;try{U2.decode(R2,{stream:!0}),D2=1}catch{}const w2=e=>e&&e.isCubeTexture;class N2 extends Oi{constructor(a,i){var s,o;const c=w2(a),d=((o=c?(s=a.image[0])==null?void 0:s.width:a.image.width)!=null?o:1024)/4,h=Math.floor(Math.log2(d)),g=Math.pow(2,h),_=3*Math.max(g,112),m=4*g,E=[c?"#define ENVMAP_TYPE_CUBE":"",`#define CUBEUV_TEXEL_WIDTH ${1/_}`,`#define CUBEUV_TEXEL_HEIGHT ${1/m}`,`#define CUBEUV_MAX_MIP ${h}.0`],M=`
        varying vec3 vWorldPosition;
        void main() 
        {
            vec4 worldPosition = ( modelMatrix * vec4( position, 1.0 ) );
            vWorldPosition = worldPosition.xyz;
            
            gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );
        }
        `,R=E.join(`
`)+`
        #define ENVMAP_TYPE_CUBE_UV
        varying vec3 vWorldPosition;
        uniform float radius;
        uniform float height;
        uniform float angle;
        #ifdef ENVMAP_TYPE_CUBE
            uniform samplerCube map;
        #else
            uniform sampler2D map;
        #endif
        // From: https://www.shadertoy.com/view/4tsBD7
        float diskIntersectWithBackFaceCulling( vec3 ro, vec3 rd, vec3 c, vec3 n, float r ) 
        {
            float d = dot ( rd, n );
            
            if( d > 0.0 ) { return 1e6; }
            
            vec3  o = ro - c;
            float t = - dot( n, o ) / d;
            vec3  q = o + rd * t;
            
            return ( dot( q, q ) < r * r ) ? t : 1e6;
        }
        // From: https://www.iquilezles.org/www/articles/intersectors/intersectors.htm
        float sphereIntersect( vec3 ro, vec3 rd, vec3 ce, float ra ) 
        {
            vec3 oc = ro - ce;
            float b = dot( oc, rd );
            float c = dot( oc, oc ) - ra * ra;
            float h = b * b - c;
            
            if( h < 0.0 ) { return -1.0; }
            
            h = sqrt( h );
            
            return - b + h;
        }
        vec3 project() 
        {
            vec3 p = normalize( vWorldPosition );
            vec3 camPos = cameraPosition;
            camPos.y -= height;
            float intersection = sphereIntersect( camPos, p, vec3( 0.0 ), radius );
            if( intersection > 0.0 ) {
                
                vec3 h = vec3( 0.0, - height, 0.0 );
                float intersection2 = diskIntersectWithBackFaceCulling( camPos, p, h, vec3( 0.0, 1.0, 0.0 ), radius );
                p = ( camPos + min( intersection, intersection2 ) * p ) / radius;
            } else {
                p = vec3( 0.0, 1.0, 0.0 );
            }
            return p;
        }
        #include <common>
        #include <cube_uv_reflection_fragment>
        void main() 
        {
            vec3 projectedWorldPosition = project();
            
            #ifdef ENVMAP_TYPE_CUBE
                vec3 outcolor = textureCube( map, projectedWorldPosition ).rgb;
            #else
                vec3 direction = normalize( projectedWorldPosition );
                vec2 uv = equirectUv( direction );
                vec3 outcolor = texture2D( map, uv ).rgb;
            #endif
            gl_FragColor = vec4( outcolor, 1.0 );
            #include <tonemapping_fragment>
            #include <${b_>=154?"colorspace_fragment":"encodings_fragment"}>
        }
        `,C={map:{value:a},height:{value:(i==null?void 0:i.height)||15},radius:{value:(i==null?void 0:i.radius)||100}},S=new Gg(1,16),v=new On({uniforms:C,fragmentShader:R,vertexShader:M,side:ei});super(S,v)}set radius(a){this.material.uniforms.radius.value=a}get radius(){return this.material.uniforms.radius.value}set height(a){this.material.uniforms.height.value=a}get height(){return this.material.uniforms.height.value}}class L2 extends Xd{constructor(a){super(a),this.type=Un}parse(a){const u=function(P,x){switch(P){case 1:throw new Error("THREE.RGBELoader: Read Error: "+(x||""));case 2:throw new Error("THREE.RGBELoader: Write Error: "+(x||""));case 3:throw new Error("THREE.RGBELoader: Bad File Format: "+(x||""));default:case 4:throw new Error("THREE.RGBELoader: Memory Error: "+(x||""))}},m=function(P,x,y){x=x||1024;let Z=P.pos,j=-1,W=0,k="",G=String.fromCharCode.apply(null,new Uint16Array(P.subarray(Z,Z+128)));for(;0>(j=G.indexOf(`
`))&&W<x&&Z<P.byteLength;)k+=G,W+=G.length,Z+=128,G+=String.fromCharCode.apply(null,new Uint16Array(P.subarray(Z,Z+128)));return-1<j?(P.pos+=W+j+1,k+G.slice(0,j)):!1},E=function(P){const x=/^#\?(\S+)/,y=/^\s*GAMMA\s*=\s*(\d+(\.\d+)?)\s*$/,B=/^\s*EXPOSURE\s*=\s*(\d+(\.\d+)?)\s*$/,Z=/^\s*FORMAT=(\S+)\s*$/,j=/^\s*\-Y\s+(\d+)\s+\+X\s+(\d+)\s*$/,W={valid:0,string:"",comments:"",programtype:"RGBE",format:"",gamma:1,exposure:1,width:0,height:0};let k,G;for((P.pos>=P.byteLength||!(k=m(P)))&&u(1,"no header found"),(G=k.match(x))||u(3,"bad initial token"),W.valid|=1,W.programtype=G[1],W.string+=k+`
`;k=m(P),k!==!1;){if(W.string+=k+`
`,k.charAt(0)==="#"){W.comments+=k+`
`;continue}if((G=k.match(y))&&(W.gamma=parseFloat(G[1])),(G=k.match(B))&&(W.exposure=parseFloat(G[1])),(G=k.match(Z))&&(W.valid|=2,W.format=G[1]),(G=k.match(j))&&(W.valid|=4,W.height=parseInt(G[1],10),W.width=parseInt(G[2],10)),W.valid&2&&W.valid&4)break}return W.valid&2||u(3,"missing format specifier"),W.valid&4||u(3,"missing image size specifier"),W},M=function(P,x,y){const B=x;if(B<8||B>32767||P[0]!==2||P[1]!==2||P[2]&128)return new Uint8Array(P);B!==(P[2]<<8|P[3])&&u(3,"wrong scanline width");const Z=new Uint8Array(4*x*y);Z.length||u(4,"unable to allocate buffer space");let j=0,W=0;const k=4*B,G=new Uint8Array(4),q=new Uint8Array(k);let re=y;for(;re>0&&W<P.byteLength;){W+4>P.byteLength&&u(1),G[0]=P[W++],G[1]=P[W++],G[2]=P[W++],G[3]=P[W++],(G[0]!=2||G[1]!=2||(G[2]<<8|G[3])!=B)&&u(3,"bad rgbe scanline format");let fe=0,pe;for(;fe<k&&W<P.byteLength;){pe=P[W++];const Me=pe>128;if(Me&&(pe-=128),(pe===0||fe+pe>k)&&u(3,"bad scanline data"),Me){const Ne=P[W++];for(let we=0;we<pe;we++)q[fe++]=Ne}else q.set(P.subarray(W,W+pe),fe),fe+=pe,W+=pe}const _e=B;for(let Me=0;Me<_e;Me++){let Ne=0;Z[j]=q[Me+Ne],Ne+=B,Z[j+1]=q[Me+Ne],Ne+=B,Z[j+2]=q[Me+Ne],Ne+=B,Z[j+3]=q[Me+Ne],j+=4}re--}return Z},R=function(P,x,y,B){const Z=P[x+3],j=Math.pow(2,Z-128)/255;y[B+0]=P[x+0]*j,y[B+1]=P[x+1]*j,y[B+2]=P[x+2]*j,y[B+3]=1},C=function(P,x,y,B){const Z=P[x+3],j=Math.pow(2,Z-128)/255;y[B+0]=Dr.toHalfFloat(Math.min(P[x+0]*j,65504)),y[B+1]=Dr.toHalfFloat(Math.min(P[x+1]*j,65504)),y[B+2]=Dr.toHalfFloat(Math.min(P[x+2]*j,65504)),y[B+3]=Dr.toHalfFloat(1)},S=new Uint8Array(a);S.pos=0;const v=E(S),T=v.width,D=v.height,U=M(S.subarray(S.pos),T,D);let L,N,z;switch(this.type){case zn:z=U.length/4;const P=new Float32Array(z*4);for(let y=0;y<z;y++)R(U,y*4,P,y*4);L=P,N=zn;break;case Un:z=U.length/4;const x=new Uint16Array(z*4);for(let y=0;y<z;y++)C(U,y*4,x,y*4);L=x,N=Un;break;default:throw new Error("THREE.RGBELoader: Unsupported type: "+this.type)}return{width:T,height:D,data:L,header:v.string,gamma:v.gamma,exposure:v.exposure,type:N}}setDataType(a){return this.type=a,this}load(a,i,s,o){function c(u,d){switch(u.type){case zn:case Un:"colorSpace"in u?u.colorSpace="srgb-linear":u.encoding=3e3,u.minFilter=cn,u.magFilter=cn,u.generateMipmaps=!1,u.flipY=!0;break}i&&i(u,d)}return super.load(a,c,s,o)}}const ao=b_>=152;class O2 extends Xd{constructor(a){super(a),this.type=Un}parse(a){const x=Math.pow(2.7182818,2.2);function y(b,I){for(var K=0,se=0;se<65536;++se)(se==0||b[se>>3]&1<<(se&7))&&(I[K++]=se);for(var me=K-1;K<65536;)I[K++]=0;return me}function B(b){for(var I=0;I<16384;I++)b[I]={},b[I].len=0,b[I].lit=0,b[I].p=null}const Z={l:0,c:0,lc:0};function j(b,I,K,se,me){for(;K<b;)I=I<<8|tt(se,me),K+=8;K-=b,Z.l=I>>K&(1<<b)-1,Z.c=I,Z.lc=K}const W=new Array(59);function k(b){for(var I=0;I<=58;++I)W[I]=0;for(var I=0;I<65537;++I)W[b[I]]+=1;for(var K=0,I=58;I>0;--I){var se=K+W[I]>>1;W[I]=K,K=se}for(var I=0;I<65537;++I){var me=b[I];me>0&&(b[I]=me|W[me]++<<6)}}function G(b,I,K,se,me,he,Fe){for(var Ue=K,Pe=0,Ae=0;me<=he;me++){if(Ue.value-K.value>se)return!1;j(6,Pe,Ae,b,Ue);var Xe=Z.l;if(Pe=Z.c,Ae=Z.lc,Fe[me]=Xe,Xe==63){if(Ue.value-K.value>se)throw"Something wrong with hufUnpackEncTable";j(8,Pe,Ae,b,Ue);var ze=Z.l+6;if(Pe=Z.c,Ae=Z.lc,me+ze>he+1)throw"Something wrong with hufUnpackEncTable";for(;ze--;)Fe[me++]=0;me--}else if(Xe>=59){var ze=Xe-59+2;if(me+ze>he+1)throw"Something wrong with hufUnpackEncTable";for(;ze--;)Fe[me++]=0;me--}}k(Fe)}function q(b){return b&63}function re(b){return b>>6}function fe(b,I,K,se){for(;I<=K;I++){var me=re(b[I]),he=q(b[I]);if(me>>he)throw"Invalid table entry";if(he>14){var Fe=se[me>>he-14];if(Fe.len)throw"Invalid table entry";if(Fe.lit++,Fe.p){var Ue=Fe.p;Fe.p=new Array(Fe.lit);for(var Pe=0;Pe<Fe.lit-1;++Pe)Fe.p[Pe]=Ue[Pe]}else Fe.p=new Array(1);Fe.p[Fe.lit-1]=I}else if(he)for(var Ae=0,Pe=1<<14-he;Pe>0;Pe--){var Fe=se[(me<<14-he)+Ae];if(Fe.len||Fe.p)throw"Invalid table entry";Fe.len=he,Fe.lit=I,Ae++}}return!0}const pe={c:0,lc:0};function _e(b,I,K,se){b=b<<8|tt(K,se),I+=8,pe.c=b,pe.lc=I}const Me={c:0,lc:0};function Ne(b,I,K,se,me,he,Fe,Ue,Pe,Ae){if(b==I){se<8&&(_e(K,se,me,Fe),K=pe.c,se=pe.lc),se-=8;var Xe=K>>se,Xe=new Uint8Array([Xe])[0];if(Pe.value+Xe>Ae)return!1;for(var ze=Ue[Pe.value-1];Xe-- >0;)Ue[Pe.value++]=ze}else if(Pe.value<Ae)Ue[Pe.value++]=b;else return!1;Me.c=K,Me.lc=se}function we(b){return b&65535}function gt(b){var I=we(b);return I>32767?I-65536:I}const ce={a:0,b:0};function xe(b,I){var K=gt(b),se=gt(I),me=se,he=K+(me&1)+(me>>1),Fe=he,Ue=he-me;ce.a=Fe,ce.b=Ue}function Ge(b,I){var K=we(b),se=we(I),me=K-(se>>1)&65535,he=se+me-32768&65535;ce.a=he,ce.b=me}function St(b,I,K,se,me,he,Fe){for(var Ue=Fe<16384,Pe=K>me?me:K,Ae=1,Xe;Ae<=Pe;)Ae<<=1;for(Ae>>=1,Xe=Ae,Ae>>=1;Ae>=1;){for(var ze=0,w=ze+he*(me-Xe),V=he*Ae,$=he*Xe,ne=se*Ae,J=se*Xe,be,Ie,Be,Ye;ze<=w;ze+=$){for(var We=ze,ut=ze+se*(K-Xe);We<=ut;We+=J){var qe=We+ne,ft=We+V,Lt=ft+ne;Ue?(xe(b[We+I],b[ft+I]),be=ce.a,Be=ce.b,xe(b[qe+I],b[Lt+I]),Ie=ce.a,Ye=ce.b,xe(be,Ie),b[We+I]=ce.a,b[qe+I]=ce.b,xe(Be,Ye),b[ft+I]=ce.a,b[Lt+I]=ce.b):(Ge(b[We+I],b[ft+I]),be=ce.a,Be=ce.b,Ge(b[qe+I],b[Lt+I]),Ie=ce.a,Ye=ce.b,Ge(be,Ie),b[We+I]=ce.a,b[qe+I]=ce.b,Ge(Be,Ye),b[ft+I]=ce.a,b[Lt+I]=ce.b)}if(K&Ae){var ft=We+V;Ue?xe(b[We+I],b[ft+I]):Ge(b[We+I],b[ft+I]),be=ce.a,b[ft+I]=ce.b,b[We+I]=be}}if(me&Ae)for(var We=ze,ut=ze+se*(K-Xe);We<=ut;We+=J){var qe=We+ne;Ue?xe(b[We+I],b[qe+I]):Ge(b[We+I],b[qe+I]),be=ce.a,b[qe+I]=ce.b,b[We+I]=be}Xe=Ae,Ae>>=1}return ze}function Ze(b,I,K,se,me,he,Fe,Ue,Pe,Ae){for(var Xe=0,ze=0,w=Ue,V=Math.trunc(me.value+(he+7)/8);me.value<V;)for(_e(Xe,ze,K,me),Xe=pe.c,ze=pe.lc;ze>=14;){var $=Xe>>ze-14&16383,ne=I[$];if(ne.len)ze-=ne.len,Ne(ne.lit,Fe,Xe,ze,K,se,me,Pe,Ae,w),Xe=Me.c,ze=Me.lc;else{if(!ne.p)throw"hufDecode issues";var J;for(J=0;J<ne.lit;J++){for(var be=q(b[ne.p[J]]);ze<be&&me.value<V;)_e(Xe,ze,K,me),Xe=pe.c,ze=pe.lc;if(ze>=be&&re(b[ne.p[J]])==(Xe>>ze-be&(1<<be)-1)){ze-=be,Ne(ne.p[J],Fe,Xe,ze,K,se,me,Pe,Ae,w),Xe=Me.c,ze=Me.lc;break}}if(J==ne.lit)throw"hufDecode issues"}}var Ie=8-he&7;for(Xe>>=Ie,ze-=Ie;ze>0;){var ne=I[Xe<<14-ze&16383];if(ne.len)ze-=ne.len,Ne(ne.lit,Fe,Xe,ze,K,se,me,Pe,Ae,w),Xe=Me.c,ze=Me.lc;else throw"hufDecode issues"}return!0}function at(b,I,K,se,me,he){var Fe={value:0},Ue=K.value,Pe=Ce(I,K),Ae=Ce(I,K);K.value+=4;var Xe=Ce(I,K);if(K.value+=4,Pe<0||Pe>=65537||Ae<0||Ae>=65537)throw"Something wrong with HUF_ENCSIZE";var ze=new Array(65537),w=new Array(16384);B(w);var V=se-(K.value-Ue);if(G(b,I,K,V,Pe,Ae,ze),Xe>8*(se-(K.value-Ue)))throw"Something wrong with hufUncompress";fe(ze,Pe,Ae,w),Ze(ze,w,b,I,K,Xe,Ae,he,me,Fe)}function Wt(b,I,K){for(var se=0;se<K;++se)I[se]=b[I[se]]}function _t(b){for(var I=1;I<b.length;I++){var K=b[I-1]+b[I]-128;b[I]=K}}function Ct(b,I){for(var K=0,se=Math.floor((b.length+1)/2),me=0,he=b.length-1;!(me>he||(I[me++]=b[K++],me>he));)I[me++]=b[se++]}function Nt(b){for(var I=b.byteLength,K=new Array,se=0,me=new DataView(b);I>0;){var he=me.getInt8(se++);if(he<0){var Fe=-he;I-=Fe+1;for(var Ue=0;Ue<Fe;Ue++)K.push(me.getUint8(se++))}else{var Fe=he;I-=2;for(var Pe=me.getUint8(se++),Ue=0;Ue<Fe+1;Ue++)K.push(Pe)}}return K}function Tt(b,I,K,se,me,he){var qe=new DataView(he.buffer),Fe=K[b.idx[0]].width,Ue=K[b.idx[0]].height,Pe=3,Ae=Math.floor(Fe/8),Xe=Math.ceil(Fe/8),ze=Math.ceil(Ue/8),w=Fe-(Xe-1)*8,V=Ue-(ze-1)*8,$={value:0},ne=new Array(Pe),J=new Array(Pe),be=new Array(Pe),Ie=new Array(Pe),Be=new Array(Pe);for(let dt=0;dt<Pe;++dt)Be[dt]=I[b.idx[dt]],ne[dt]=dt<1?0:ne[dt-1]+Xe*ze,J[dt]=new Float32Array(64),be[dt]=new Uint16Array(64),Ie[dt]=new Uint16Array(Xe*64);for(let dt=0;dt<ze;++dt){var Ye=8;dt==ze-1&&(Ye=V);var We=8;for(let ht=0;ht<Xe;++ht){ht==Xe-1&&(We=w);for(let lt=0;lt<Pe;++lt)be[lt].fill(0),be[lt][0]=me[ne[lt]++],Pt($,se,be[lt]),Q(be[lt],J[lt]),$t(J[lt]);bt(J);for(let lt=0;lt<Pe;++lt)Ft(J[lt],Ie[lt],ht*64)}let Je=0;for(let ht=0;ht<Pe;++ht){const lt=K[b.idx[ht]].type;for(let rn=8*dt;rn<8*dt+Ye;++rn){Je=Be[ht][rn];for(let Qn=0;Qn<Ae;++Qn){const nn=Qn*64+(rn&7)*8;qe.setUint16(Je+0*lt,Ie[ht][nn+0],!0),qe.setUint16(Je+2*lt,Ie[ht][nn+1],!0),qe.setUint16(Je+4*lt,Ie[ht][nn+2],!0),qe.setUint16(Je+6*lt,Ie[ht][nn+3],!0),qe.setUint16(Je+8*lt,Ie[ht][nn+4],!0),qe.setUint16(Je+10*lt,Ie[ht][nn+5],!0),qe.setUint16(Je+12*lt,Ie[ht][nn+6],!0),qe.setUint16(Je+14*lt,Ie[ht][nn+7],!0),Je+=16*lt}}if(Ae!=Xe)for(let rn=8*dt;rn<8*dt+Ye;++rn){const Qn=Be[ht][rn]+8*Ae*2*lt,nn=Ae*64+(rn&7)*8;for(let ni=0;ni<We;++ni)qe.setUint16(Qn+ni*2*lt,Ie[ht][nn+ni],!0)}}}for(var ut=new Uint16Array(Fe),qe=new DataView(he.buffer),ft=0;ft<Pe;++ft){K[b.idx[ft]].decoded=!0;var Lt=K[b.idx[ft]].type;if(K[ft].type==2)for(var en=0;en<Ue;++en){const dt=Be[ft][en];for(var Bt=0;Bt<Fe;++Bt)ut[Bt]=qe.getUint16(dt+Bt*2*Lt,!0);for(var Bt=0;Bt<Fe;++Bt)qe.setFloat32(dt+Bt*2*Lt,de(ut[Bt]),!0)}}}function Pt(b,I,K){for(var se,me=1;me<64;)se=I[b.value],se==65280?me=64:se>>8==255?me+=se&255:(K[me]=se,me++),b.value++}function Q(b,I){I[0]=de(b[0]),I[1]=de(b[1]),I[2]=de(b[5]),I[3]=de(b[6]),I[4]=de(b[14]),I[5]=de(b[15]),I[6]=de(b[27]),I[7]=de(b[28]),I[8]=de(b[2]),I[9]=de(b[4]),I[10]=de(b[7]),I[11]=de(b[13]),I[12]=de(b[16]),I[13]=de(b[26]),I[14]=de(b[29]),I[15]=de(b[42]),I[16]=de(b[3]),I[17]=de(b[8]),I[18]=de(b[12]),I[19]=de(b[17]),I[20]=de(b[25]),I[21]=de(b[30]),I[22]=de(b[41]),I[23]=de(b[43]),I[24]=de(b[9]),I[25]=de(b[11]),I[26]=de(b[18]),I[27]=de(b[24]),I[28]=de(b[31]),I[29]=de(b[40]),I[30]=de(b[44]),I[31]=de(b[53]),I[32]=de(b[10]),I[33]=de(b[19]),I[34]=de(b[23]),I[35]=de(b[32]),I[36]=de(b[39]),I[37]=de(b[45]),I[38]=de(b[52]),I[39]=de(b[54]),I[40]=de(b[20]),I[41]=de(b[22]),I[42]=de(b[33]),I[43]=de(b[38]),I[44]=de(b[46]),I[45]=de(b[51]),I[46]=de(b[55]),I[47]=de(b[60]),I[48]=de(b[21]),I[49]=de(b[34]),I[50]=de(b[37]),I[51]=de(b[47]),I[52]=de(b[50]),I[53]=de(b[56]),I[54]=de(b[59]),I[55]=de(b[61]),I[56]=de(b[35]),I[57]=de(b[36]),I[58]=de(b[48]),I[59]=de(b[49]),I[60]=de(b[57]),I[61]=de(b[58]),I[62]=de(b[62]),I[63]=de(b[63])}function $t(b){const I=.5*Math.cos(.7853975),K=.5*Math.cos(3.14159/16),se=.5*Math.cos(3.14159/8),me=.5*Math.cos(3*3.14159/16),he=.5*Math.cos(5*3.14159/16),Fe=.5*Math.cos(3*3.14159/8),Ue=.5*Math.cos(7*3.14159/16);for(var Pe=new Array(4),Ae=new Array(4),Xe=new Array(4),ze=new Array(4),w=0;w<8;++w){var V=w*8;Pe[0]=se*b[V+2],Pe[1]=Fe*b[V+2],Pe[2]=se*b[V+6],Pe[3]=Fe*b[V+6],Ae[0]=K*b[V+1]+me*b[V+3]+he*b[V+5]+Ue*b[V+7],Ae[1]=me*b[V+1]-Ue*b[V+3]-K*b[V+5]-he*b[V+7],Ae[2]=he*b[V+1]-K*b[V+3]+Ue*b[V+5]+me*b[V+7],Ae[3]=Ue*b[V+1]-he*b[V+3]+me*b[V+5]-K*b[V+7],Xe[0]=I*(b[V+0]+b[V+4]),Xe[3]=I*(b[V+0]-b[V+4]),Xe[1]=Pe[0]+Pe[3],Xe[2]=Pe[1]-Pe[2],ze[0]=Xe[0]+Xe[1],ze[1]=Xe[3]+Xe[2],ze[2]=Xe[3]-Xe[2],ze[3]=Xe[0]-Xe[1],b[V+0]=ze[0]+Ae[0],b[V+1]=ze[1]+Ae[1],b[V+2]=ze[2]+Ae[2],b[V+3]=ze[3]+Ae[3],b[V+4]=ze[3]-Ae[3],b[V+5]=ze[2]-Ae[2],b[V+6]=ze[1]-Ae[1],b[V+7]=ze[0]-Ae[0]}for(var $=0;$<8;++$)Pe[0]=se*b[16+$],Pe[1]=Fe*b[16+$],Pe[2]=se*b[48+$],Pe[3]=Fe*b[48+$],Ae[0]=K*b[8+$]+me*b[24+$]+he*b[40+$]+Ue*b[56+$],Ae[1]=me*b[8+$]-Ue*b[24+$]-K*b[40+$]-he*b[56+$],Ae[2]=he*b[8+$]-K*b[24+$]+Ue*b[40+$]+me*b[56+$],Ae[3]=Ue*b[8+$]-he*b[24+$]+me*b[40+$]-K*b[56+$],Xe[0]=I*(b[$]+b[32+$]),Xe[3]=I*(b[$]-b[32+$]),Xe[1]=Pe[0]+Pe[3],Xe[2]=Pe[1]-Pe[2],ze[0]=Xe[0]+Xe[1],ze[1]=Xe[3]+Xe[2],ze[2]=Xe[3]-Xe[2],ze[3]=Xe[0]-Xe[1],b[0+$]=ze[0]+Ae[0],b[8+$]=ze[1]+Ae[1],b[16+$]=ze[2]+Ae[2],b[24+$]=ze[3]+Ae[3],b[32+$]=ze[3]-Ae[3],b[40+$]=ze[2]-Ae[2],b[48+$]=ze[1]-Ae[1],b[56+$]=ze[0]-Ae[0]}function bt(b){for(var I=0;I<64;++I){var K=b[0][I],se=b[1][I],me=b[2][I];b[0][I]=K+1.5747*me,b[1][I]=K-.1873*se-.4682*me,b[2][I]=K+1.8556*se}}function Ft(b,I,K){for(var se=0;se<64;++se)I[K+se]=Dr.toHalfFloat(ot(b[se]))}function ot(b){return b<=1?Math.sign(b)*Math.pow(Math.abs(b),2.2):Math.sign(b)*Math.pow(x,Math.abs(b)-1)}function H(b){return new DataView(b.array.buffer,b.offset.value,b.size)}function A(b){var I=b.viewer.buffer.slice(b.offset.value,b.offset.value+b.size),K=new Uint8Array(Nt(I)),se=new Uint8Array(K.length);return _t(K),Ct(K,se),new DataView(se.buffer)}function te(b){var I=b.array.slice(b.offset.value,b.offset.value+b.size),K=Ml(I),se=new Uint8Array(K.length);return _t(K),Ct(K,se),new DataView(se.buffer)}function ge(b){for(var I=b.viewer,K={value:b.offset.value},se=new Uint16Array(b.width*b.scanlineBlockSize*(b.channels*b.type)),me=new Uint8Array(8192),he=0,Fe=new Array(b.channels),Ue=0;Ue<b.channels;Ue++)Fe[Ue]={},Fe[Ue].start=he,Fe[Ue].end=Fe[Ue].start,Fe[Ue].nx=b.width,Fe[Ue].ny=b.lines,Fe[Ue].size=b.type,he+=Fe[Ue].nx*Fe[Ue].ny*Fe[Ue].size;var Pe=Oe(I,K),Ae=Oe(I,K);if(Ae>=8192)throw"Something is wrong with PIZ_COMPRESSION BITMAP_SIZE";if(Pe<=Ae)for(var Ue=0;Ue<Ae-Pe+1;Ue++)me[Ue+Pe]=nt(I,K);var Xe=new Uint16Array(65536),ze=y(me,Xe),w=Ce(I,K);at(b.array,I,K,w,se,he);for(var Ue=0;Ue<b.channels;++Ue)for(var V=Fe[Ue],$=0;$<Fe[Ue].size;++$)St(se,V.start+$,V.nx,V.size,V.ny,V.nx*V.size,ze);Wt(Xe,se,he);for(var ne=0,J=new Uint8Array(se.buffer.byteLength),be=0;be<b.lines;be++)for(var Ie=0;Ie<b.channels;Ie++){var V=Fe[Ie],Be=V.nx*V.size,Ye=new Uint8Array(se.buffer,V.end*2,Be*2);J.set(Ye,ne),ne+=Be*2,V.end+=Be}return new DataView(J.buffer)}function Ee(b){var I=b.array.slice(b.offset.value,b.offset.value+b.size),K=Ml(I);const se=b.lines*b.channels*b.width,me=b.type==1?new Uint16Array(se):new Uint32Array(se);let he=0,Fe=0;const Ue=new Array(4);for(let Pe=0;Pe<b.lines;Pe++)for(let Ae=0;Ae<b.channels;Ae++){let Xe=0;switch(b.type){case 1:Ue[0]=he,Ue[1]=Ue[0]+b.width,he=Ue[1]+b.width;for(let ze=0;ze<b.width;++ze){const w=K[Ue[0]++]<<8|K[Ue[1]++];Xe+=w,me[Fe]=Xe,Fe++}break;case 2:Ue[0]=he,Ue[1]=Ue[0]+b.width,Ue[2]=Ue[1]+b.width,he=Ue[2]+b.width;for(let ze=0;ze<b.width;++ze){const w=K[Ue[0]++]<<24|K[Ue[1]++]<<16|K[Ue[2]++]<<8;Xe+=w,me[Fe]=Xe,Fe++}break}}return new DataView(me.buffer)}function ve(b){var I=b.viewer,K={value:b.offset.value},se=new Uint8Array(b.width*b.lines*(b.channels*b.type*2)),me={version:Le(I,K),unknownUncompressedSize:Le(I,K),unknownCompressedSize:Le(I,K),acCompressedSize:Le(I,K),dcCompressedSize:Le(I,K),rleCompressedSize:Le(I,K),rleUncompressedSize:Le(I,K),rleRawSize:Le(I,K),totalAcUncompressedCount:Le(I,K),totalDcUncompressedCount:Le(I,K),acCompression:Le(I,K)};if(me.version<2)throw"EXRLoader.parse: "+Kn.compression+" version "+me.version+" is unsupported";for(var he=new Array,Fe=Oe(I,K)-2;Fe>0;){var Ue=rt(I.buffer,K),Pe=nt(I,K),Ae=Pe>>2&3,Xe=(Pe>>4)-1,ze=new Int8Array([Xe])[0],w=nt(I,K);he.push({name:Ue,index:ze,type:w,compression:Ae}),Fe-=Ue.length+3}for(var V=Kn.channels,$=new Array(b.channels),ne=0;ne<b.channels;++ne){var J=$[ne]={},be=V[ne];J.name=be.name,J.compression=0,J.decoded=!1,J.type=be.pixelType,J.pLinear=be.pLinear,J.width=b.width,J.height=b.lines}for(var Ie={idx:new Array(3)},Be=0;Be<b.channels;++Be)for(var J=$[Be],ne=0;ne<he.length;++ne){var Ye=he[ne];J.name==Ye.name&&(J.compression=Ye.compression,Ye.index>=0&&(Ie.idx[Ye.index]=Be),J.offset=Be)}if(me.acCompressedSize>0)switch(me.acCompression){case 0:var qe=new Uint16Array(me.totalAcUncompressedCount);at(b.array,I,K,me.acCompressedSize,qe,me.totalAcUncompressedCount);break;case 1:var We=b.array.slice(K.value,K.value+me.totalAcUncompressedCount),ut=Ml(We),qe=new Uint16Array(ut.buffer);K.value+=me.totalAcUncompressedCount;break}if(me.dcCompressedSize>0){var ft={array:b.array,offset:K,size:me.dcCompressedSize},Lt=new Uint16Array(te(ft).buffer);K.value+=me.dcCompressedSize}if(me.rleRawSize>0){var We=b.array.slice(K.value,K.value+me.rleCompressedSize),ut=Ml(We),en=Nt(ut.buffer);K.value+=me.rleCompressedSize}for(var Bt=0,dt=new Array($.length),ne=0;ne<dt.length;++ne)dt[ne]=new Array;for(var Je=0;Je<b.lines;++Je)for(var ht=0;ht<$.length;++ht)dt[ht].push(Bt),Bt+=$[ht].width*b.type*2;Tt(Ie,dt,$,qe,Lt,se);for(var ne=0;ne<$.length;++ne){var J=$[ne];if(!J.decoded)switch(J.compression){case 2:for(var lt=0,rn=0,Je=0;Je<b.lines;++Je){for(var Qn=dt[ne][lt],nn=0;nn<J.width;++nn){for(var ni=0;ni<2*J.type;++ni)se[Qn++]=en[rn+ni*J.width*J.height];rn++}lt++}break;case 1:default:throw"EXRLoader.parse: unsupported channel compression"}}return new DataView(se.buffer)}function rt(b,I){for(var K=new Uint8Array(b),se=0;K[I.value+se]!=0;)se+=1;var me=new TextDecoder().decode(K.slice(I.value,I.value+se));return I.value=I.value+se+1,me}function je(b,I,K){var se=new TextDecoder().decode(new Uint8Array(b).slice(I.value,I.value+K));return I.value=I.value+K,se}function st(b,I){var K=ye(b,I),se=Ce(b,I);return[K,se]}function mt(b,I){var K=Ce(b,I),se=Ce(b,I);return[K,se]}function ye(b,I){var K=b.getInt32(I.value,!0);return I.value=I.value+4,K}function Ce(b,I){var K=b.getUint32(I.value,!0);return I.value=I.value+4,K}function tt(b,I){var K=b[I.value];return I.value=I.value+1,K}function nt(b,I){var K=b.getUint8(I.value);return I.value=I.value+1,K}const Le=function(b,I){let K;return"getBigInt64"in DataView.prototype?K=Number(b.getBigInt64(I.value,!0)):K=b.getUint32(I.value+4,!0)+Number(b.getUint32(I.value,!0)<<32),I.value+=8,K};function ct(b,I){var K=b.getFloat32(I.value,!0);return I.value+=4,K}function ee(b,I){return Dr.toHalfFloat(ct(b,I))}function de(b){var I=(b&31744)>>10,K=b&1023;return(b>>15?-1:1)*(I?I===31?K?NaN:1/0:Math.pow(2,I-15)*(1+K/1024):6103515625e-14*(K/1024))}function Oe(b,I){var K=b.getUint16(I.value,!0);return I.value+=2,K}function Qe(b,I){return de(Oe(b,I))}function De(b,I,K,se){for(var me=K.value,he=[];K.value<me+se-1;){var Fe=rt(I,K),Ue=ye(b,K),Pe=nt(b,K);K.value+=3;var Ae=ye(b,K),Xe=ye(b,K);he.push({name:Fe,pixelType:Ue,pLinear:Pe,xSampling:Ae,ySampling:Xe})}return K.value+=1,he}function Te(b,I){var K=ct(b,I),se=ct(b,I),me=ct(b,I),he=ct(b,I),Fe=ct(b,I),Ue=ct(b,I),Pe=ct(b,I),Ae=ct(b,I);return{redX:K,redY:se,greenX:me,greenY:he,blueX:Fe,blueY:Ue,whiteX:Pe,whiteY:Ae}}function ke(b,I){var K=["NO_COMPRESSION","RLE_COMPRESSION","ZIPS_COMPRESSION","ZIP_COMPRESSION","PIZ_COMPRESSION","PXR24_COMPRESSION","B44_COMPRESSION","B44A_COMPRESSION","DWAA_COMPRESSION","DWAB_COMPRESSION"],se=nt(b,I);return K[se]}function Et(b,I){var K=Ce(b,I),se=Ce(b,I),me=Ce(b,I),he=Ce(b,I);return{xMin:K,yMin:se,xMax:me,yMax:he}}function kt(b,I){var K=["INCREASING_Y"],se=nt(b,I);return K[se]}function Vt(b,I){var K=ct(b,I),se=ct(b,I);return[K,se]}function ci(b,I){var K=ct(b,I),se=ct(b,I),me=ct(b,I);return[K,se,me]}function mi(b,I,K,se,me){if(se==="string"||se==="stringvector"||se==="iccProfile")return je(I,K,me);if(se==="chlist")return De(b,I,K,me);if(se==="chromaticities")return Te(b,K);if(se==="compression")return ke(b,K);if(se==="box2i")return Et(b,K);if(se==="lineOrder")return kt(b,K);if(se==="float")return ct(b,K);if(se==="v2f")return Vt(b,K);if(se==="v3f")return ci(b,K);if(se==="int")return ye(b,K);if(se==="rational")return st(b,K);if(se==="timecode")return mt(b,K);if(se==="preview")return K.value+=me,"skipped";K.value+=me}function Vr(b,I,K){const se={};if(b.getUint32(0,!0)!=20000630)throw"THREE.EXRLoader: provided file doesn't appear to be in OpenEXR format.";se.version=b.getUint8(4);const me=b.getUint8(5);se.spec={singleTile:!!(me&2),longName:!!(me&4),deepFormat:!!(me&8),multiPart:!!(me&16)},K.value=8;for(var he=!0;he;){var Fe=rt(I,K);if(Fe==0)he=!1;else{var Ue=rt(I,K),Pe=Ce(b,K),Ae=mi(b,I,K,Ue,Pe);Ae===void 0?console.warn(`EXRLoader.parse: skipped unknown header attribute type '${Ue}'.`):se[Fe]=Ae}}if((me&-5)!=0)throw console.error("EXRHeader:",se),"THREE.EXRLoader: provided file is currently unsupported.";return se}function La(b,I,K,se,me){const he={size:0,viewer:I,array:K,offset:se,width:b.dataWindow.xMax-b.dataWindow.xMin+1,height:b.dataWindow.yMax-b.dataWindow.yMin+1,channels:b.channels.length,bytesPerLine:null,lines:null,inputSize:null,type:b.channels[0].pixelType,uncompress:null,getter:null,format:null,[ao?"colorSpace":"encoding"]:null};switch(b.compression){case"NO_COMPRESSION":he.lines=1,he.uncompress=H;break;case"RLE_COMPRESSION":he.lines=1,he.uncompress=A;break;case"ZIPS_COMPRESSION":he.lines=1,he.uncompress=te;break;case"ZIP_COMPRESSION":he.lines=16,he.uncompress=te;break;case"PIZ_COMPRESSION":he.lines=32,he.uncompress=ge;break;case"PXR24_COMPRESSION":he.lines=16,he.uncompress=Ee;break;case"DWAA_COMPRESSION":he.lines=32,he.uncompress=ve;break;case"DWAB_COMPRESSION":he.lines=256,he.uncompress=ve;break;default:throw"EXRLoader.parse: "+b.compression+" is unsupported"}if(he.scanlineBlockSize=he.lines,he.type==1)switch(me){case zn:he.getter=Qe,he.inputSize=2;break;case Un:he.getter=Oe,he.inputSize=2;break}else if(he.type==2)switch(me){case zn:he.getter=ct,he.inputSize=4;break;case Un:he.getter=ee,he.inputSize=4}else throw"EXRLoader.parse: unsupported pixelType "+he.type+" for "+b.compression+".";he.blockCount=(b.dataWindow.yMax+1)/he.scanlineBlockSize;for(var Fe=0;Fe<he.blockCount;Fe++)Le(I,se);he.outputChannels=he.channels==3?4:he.channels;const Ue=he.width*he.height*he.outputChannels;switch(me){case zn:he.byteArray=new Float32Array(Ue),he.channels<he.outputChannels&&he.byteArray.fill(1,0,Ue);break;case Un:he.byteArray=new Uint16Array(Ue),he.channels<he.outputChannels&&he.byteArray.fill(15360,0,Ue);break;default:console.error("THREE.EXRLoader: unsupported type: ",me);break}return he.bytesPerLine=he.width*he.inputSize*he.channels,he.outputChannels==4?he.format=oi:he.format=Dd,ao?he.colorSpace="srgb-linear":he.encoding=3e3,he}const Pi=new DataView(a),Ii=new Uint8Array(a),Ki={value:0},Kn=Vr(Pi,a,Ki),vt=La(Kn,Pi,Ii,Ki,this.type),Qi={value:0},pn={R:0,G:1,B:2,A:3,Y:0};for(let b=0;b<vt.height/vt.scanlineBlockSize;b++){const I=Ce(Pi,Ki);vt.size=Ce(Pi,Ki),vt.lines=I+vt.scanlineBlockSize>vt.height?vt.height-I:vt.scanlineBlockSize;const se=vt.size<vt.lines*vt.bytesPerLine?vt.uncompress(vt):H(vt);Ki.value+=vt.size;for(let me=0;me<vt.scanlineBlockSize;me++){const he=me+b*vt.scanlineBlockSize;if(he>=vt.height)break;for(let Fe=0;Fe<vt.channels;Fe++){const Ue=pn[Kn.channels[Fe].name];for(let Pe=0;Pe<vt.width;Pe++){Qi.value=(me*(vt.channels*vt.width)+Fe*vt.width+Pe)*vt.inputSize;const Ae=(vt.height-1-he)*(vt.width*vt.outputChannels)+Pe*vt.outputChannels+Ue;vt.byteArray[Ae]=vt.getter(se,Qi)}}}}return{header:Kn,width:vt.width,height:vt.height,data:vt.byteArray,format:vt.format,[ao?"colorSpace":"encoding"]:vt[ao?"colorSpace":"encoding"],type:this.type}}setDataType(a){return this.type=a,this}load(a,i,s,o){function c(u,d){ao?u.colorSpace=d.colorSpace:u.encoding=d.encoding,u.minFilter=cn,u.magFilter=cn,u.generateMipmaps=!1,u.flipY=!1,i&&i(u,d)}return super.load(a,c,s,o)}}function mc(e,a,i,s){var o;return o=class extends On{constructor(c){super({vertexShader:a,fragmentShader:i,...c});for(const u in e)this.uniforms[u]=new At(e[u]),Object.defineProperty(this,u,{get(){return this.uniforms[u].value},set(d){this.uniforms[u].value=d}});this.uniforms=Nd.clone(this.uniforms)}},o.key=ln.generateUUID(),o}const lf=e=>e===Object(e)&&!Array.isArray(e)&&typeof e!="function";function Uo(e,a){const i=tn(c=>c.gl),s=Na(fc,lf(e)?Object.values(e):e);return X.useLayoutEffect(()=>{a==null||a(s)},[a]),X.useEffect(()=>{if("initTexture"in i){let c=[];Array.isArray(s)?c=s:s instanceof qi?c=[s]:lf(s)&&(c=Object.values(s)),c.forEach(u=>{u instanceof qi&&i.initTexture(u)})}},[i,s]),X.useMemo(()=>{if(lf(e)){const c={};let u=0;for(const d in e)c[d]=s[u++];return c}else return s},[e,s])}Uo.preload=e=>Na.preload(fc,e);Uo.clear=e=>Na.clear(fc,e);function P2(e,a,i){const s=tn(M=>M.size),o=tn(M=>M.viewport),c=typeof e=="number"?e:s.width*o.dpr,u=s.height*o.dpr,d=(typeof e=="number"?i:e)||{},{samples:h=0,depth:g,..._}=d,m=g??d.depthBuffer,E=X.useMemo(()=>{const M=new xn(c,u,{minFilter:cn,magFilter:cn,type:Un,..._});return m&&(M.depthTexture=new Ir(c,u,zn)),M.samples=h,M},[]);return X.useLayoutEffect(()=>{E.setSize(c,u),h&&(E.samples=h)},[h,E,c,u]),X.useEffect(()=>()=>E.dispose(),[]),E}const I2=e=>typeof e=="function",B2=X.forwardRef(({envMap:e,resolution:a=256,frames:i=1/0,makeDefault:s,children:o,...c},u)=>{const d=tn(({set:S})=>S),h=tn(({camera:S})=>S),g=tn(({size:S})=>S),_=X.useRef(null);X.useImperativeHandle(u,()=>_.current,[]);const m=X.useRef(null),E=P2(a);X.useLayoutEffect(()=>{c.manual||(_.current.aspect=g.width/g.height)},[g,c]),X.useLayoutEffect(()=>{_.current.updateProjectionMatrix()});let M=0,R=null;const C=I2(o);return Pn(S=>{C&&(i===1/0||M<i)&&(m.current.visible=!1,S.gl.setRenderTarget(E),R=S.scene.background,e&&(S.scene.background=e),S.gl.render(S.scene,_.current),S.scene.background=R,S.gl.setRenderTarget(null),m.current.visible=!0,M++)}),X.useLayoutEffect(()=>{if(s){const S=h;return d(()=>({camera:_.current})),()=>d(()=>({camera:S}))}},[_,s,d]),X.createElement(X.Fragment,null,X.createElement("perspectiveCamera",Cs({ref:_},c),!C&&o),X.createElement("group",{ref:m},C&&o(E.texture)))});/*!
 * camera-controls
 * https://github.com/yomotsu/camera-controls
 * (c) 2017 @yomotsu
 * Released under the MIT License.
 */const An={LEFT:1,RIGHT:2,MIDDLE:4},le=Object.freeze({NONE:0,ROTATE:1,TRUCK:2,SCREEN_PAN:4,OFFSET:8,DOLLY:16,ZOOM:32,TOUCH_ROTATE:64,TOUCH_TRUCK:128,TOUCH_SCREEN_PAN:256,TOUCH_OFFSET:512,TOUCH_DOLLY:1024,TOUCH_ZOOM:2048,TOUCH_DOLLY_TRUCK:4096,TOUCH_DOLLY_SCREEN_PAN:8192,TOUCH_DOLLY_OFFSET:16384,TOUCH_DOLLY_ROTATE:32768,TOUCH_ZOOM_TRUCK:65536,TOUCH_ZOOM_OFFSET:131072,TOUCH_ZOOM_SCREEN_PAN:262144,TOUCH_ZOOM_ROTATE:524288}),_s={NONE:0,IN:1,OUT:-1};function br(e){return e.isPerspectiveCamera}function Ja(e){return e.isOrthographicCamera}const Ka=Math.PI*2,uv=Math.PI/2,N_=1e-5,ro=Math.PI/180;function aa(e,a,i){return Math.max(a,Math.min(i,e))}function gn(e,a=N_){return Math.abs(e)<a}function an(e,a,i=N_){return gn(e-a,i)}function fv(e,a){return Math.round(e/a)*a}function so(e){return isFinite(e)?e:e<0?-Number.MAX_VALUE:Number.MAX_VALUE}function oo(e){return Math.abs(e)<Number.MAX_VALUE?e:e*(1/0)}function yl(e,a,i,s,o=1/0,c){s=Math.max(1e-4,s);const u=2/s,d=u*c,h=1/(1+d+.48*d*d+.235*d*d*d);let g=e-a;const _=a,m=o*s;g=aa(g,-m,m),a=e-g;const E=(i.value+u*g)*c;i.value=(i.value-u*E)*h;let M=a+(g+E)*h;return _-e>0==M>_&&(M=_,i.value=(M-_)/c),M}function dv(e,a,i,s,o=1/0,c,u){s=Math.max(1e-4,s);const d=2/s,h=d*c,g=1/(1+h+.48*h*h+.235*h*h*h);let _=a.x,m=a.y,E=a.z,M=e.x-_,R=e.y-m,C=e.z-E;const S=_,v=m,T=E,D=o*s,U=D*D,L=M*M+R*R+C*C;if(L>U){const k=Math.sqrt(L);M=M/k*D,R=R/k*D,C=C/k*D}_=e.x-M,m=e.y-R,E=e.z-C;const N=(i.x+d*M)*c,z=(i.y+d*R)*c,P=(i.z+d*C)*c;i.x=(i.x-d*N)*g,i.y=(i.y-d*z)*g,i.z=(i.z-d*P)*g,u.x=_+(M+N)*g,u.y=m+(R+z)*g,u.z=E+(C+P)*g;const x=S-e.x,y=v-e.y,B=T-e.z,Z=u.x-S,j=u.y-v,W=u.z-T;return x*Z+y*j+B*W>0&&(u.x=S,u.y=v,u.z=T,i.x=(u.x-S)/c,i.y=(u.y-v)/c,i.z=(u.z-T)/c),u}function cf(e,a){a.set(0,0),e.forEach(i=>{a.x+=i.clientX,a.y+=i.clientY}),a.x/=e.length,a.y/=e.length}function uf(e,a){return Ja(e)?(console.warn(`${a} is not supported in OrthographicCamera`),!0):!1}class F2{constructor(){Re(this,"_listeners",{})}addEventListener(a,i){const s=this._listeners;s[a]===void 0&&(s[a]=[]),s[a].indexOf(i)===-1&&s[a].push(i)}hasEventListener(a,i){const s=this._listeners;return s[a]!==void 0&&s[a].indexOf(i)!==-1}removeEventListener(a,i){const o=this._listeners[a];if(o!==void 0){const c=o.indexOf(i);c!==-1&&o.splice(c,1)}}removeAllEventListeners(a){if(!a){this._listeners={};return}Array.isArray(this._listeners[a])&&(this._listeners[a].length=0)}dispatchEvent(a){const s=this._listeners[a.type];if(s!==void 0){a.target=this;const o=s.slice(0);for(let c=0,u=o.length;c<u;c++)o[c].call(this,a)}}}const H2="3.1.2",bl=1/8;var Bv;const z2=/Mac/.test((Bv=globalThis==null?void 0:globalThis.navigator)==null?void 0:Bv.platform);let yt,hv,Al,ff,_i,Dt,Qt,Es,lo,ha,pa,Ar,pv,mv,Ni,Ss,xs,vv,df,gv,hf,pf,Rl,zl=class vd extends F2{constructor(i,s){super();Re(this,"minPolarAngle",0);Re(this,"maxPolarAngle",Math.PI);Re(this,"minAzimuthAngle",-1/0);Re(this,"maxAzimuthAngle",1/0);Re(this,"minDistance",Number.EPSILON);Re(this,"maxDistance",1/0);Re(this,"infinityDolly",!1);Re(this,"minZoom",.01);Re(this,"maxZoom",1/0);Re(this,"smoothTime",.25);Re(this,"draggingSmoothTime",.125);Re(this,"maxSpeed",1/0);Re(this,"azimuthRotateSpeed",1);Re(this,"polarRotateSpeed",1);Re(this,"dollySpeed",1);Re(this,"dollyDragInverted",!1);Re(this,"truckSpeed",2);Re(this,"dollyToCursor",!1);Re(this,"dragToOffset",!1);Re(this,"boundaryFriction",0);Re(this,"restThreshold",.01);Re(this,"colliderMeshes",[]);Re(this,"mouseButtons");Re(this,"touches");Re(this,"cancel",()=>{});Re(this,"lockPointer");Re(this,"unlockPointer");Re(this,"_enabled",!0);Re(this,"_camera");Re(this,"_yAxisUpSpace");Re(this,"_yAxisUpSpaceInverse");Re(this,"_state",le.NONE);Re(this,"_domElement");Re(this,"_viewport",null);Re(this,"_target");Re(this,"_targetEnd");Re(this,"_focalOffset");Re(this,"_focalOffsetEnd");Re(this,"_spherical");Re(this,"_sphericalEnd");Re(this,"_lastDistance");Re(this,"_zoom");Re(this,"_zoomEnd");Re(this,"_lastZoom");Re(this,"_cameraUp0");Re(this,"_target0");Re(this,"_position0");Re(this,"_zoom0");Re(this,"_focalOffset0");Re(this,"_dollyControlCoord");Re(this,"_changedDolly",0);Re(this,"_changedZoom",0);Re(this,"_nearPlaneCorners");Re(this,"_hasRested",!0);Re(this,"_boundary");Re(this,"_boundaryEnclosesCamera",!1);Re(this,"_needsUpdate",!0);Re(this,"_updatedLastTime",!1);Re(this,"_elementRect",new DOMRect);Re(this,"_isDragging",!1);Re(this,"_dragNeedsUpdate",!0);Re(this,"_activePointers",[]);Re(this,"_lockedPointer",null);Re(this,"_interactiveArea",new DOMRect(0,0,1,1));Re(this,"_isUserControllingRotate",!1);Re(this,"_isUserControllingDolly",!1);Re(this,"_isUserControllingTruck",!1);Re(this,"_isUserControllingOffset",!1);Re(this,"_isUserControllingZoom",!1);Re(this,"_lastDollyDirection",_s.NONE);Re(this,"_thetaVelocity",{value:0});Re(this,"_phiVelocity",{value:0});Re(this,"_radiusVelocity",{value:0});Re(this,"_targetVelocity",new yt.Vector3);Re(this,"_focalOffsetVelocity",new yt.Vector3);Re(this,"_zoomVelocity",{value:0});Re(this,"_truckInternal",(i,s,o,c)=>{let u,d;if(br(this._camera)){const h=Dt.copy(this._camera.position).sub(this._target),g=this._camera.getEffectiveFOV()*ro,_=h.length()*Math.tan(g*.5);u=this.truckSpeed*i*_/this._elementRect.height,d=this.truckSpeed*s*_/this._elementRect.height}else if(Ja(this._camera)){const h=this._camera;u=this.truckSpeed*i*(h.right-h.left)/h.zoom/this._elementRect.width,d=this.truckSpeed*s*(h.top-h.bottom)/h.zoom/this._elementRect.height}else return;c?(o?this.setFocalOffset(this._focalOffsetEnd.x+u,this._focalOffsetEnd.y,this._focalOffsetEnd.z,!0):this.truck(u,0,!0),this.forward(-d,!0)):o?this.setFocalOffset(this._focalOffsetEnd.x+u,this._focalOffsetEnd.y+d,this._focalOffsetEnd.z,!0):this.truck(u,d,!0)});Re(this,"_rotateInternal",(i,s)=>{const o=Ka*this.azimuthRotateSpeed*i/this._elementRect.height,c=Ka*this.polarRotateSpeed*s/this._elementRect.height;this.rotate(o,c,!0)});Re(this,"_dollyInternal",(i,s,o)=>{const c=Math.pow(.95,-i*this.dollySpeed),u=this._sphericalEnd.radius,d=this._sphericalEnd.radius*c,h=aa(d,this.minDistance,this.maxDistance),g=h-d;this.infinityDolly&&this.dollyToCursor?this._dollyToNoClamp(d,!0):this.infinityDolly&&!this.dollyToCursor?(this.dollyInFixed(g,!0),this._dollyToNoClamp(h,!0)):this._dollyToNoClamp(h,!0),this.dollyToCursor&&(this._changedDolly+=(this.infinityDolly?d:h)-u,this._dollyControlCoord.set(s,o)),this._lastDollyDirection=Math.sign(-i)});Re(this,"_zoomInternal",(i,s,o)=>{const c=Math.pow(.95,i*this.dollySpeed),u=this._zoom,d=this._zoom*c;this.zoomTo(d,!0),this.dollyToCursor&&(this._changedZoom+=d-u,this._dollyControlCoord.set(s,o))});typeof yt>"u"&&console.error("camera-controls: `THREE` is undefined. You must first run `CameraControls.install( { THREE: THREE } )`. Check the docs for further information."),this._camera=i,this._yAxisUpSpace=new yt.Quaternion().setFromUnitVectors(this._camera.up,Al),this._yAxisUpSpaceInverse=this._yAxisUpSpace.clone().invert(),this._state=le.NONE,this._target=new yt.Vector3,this._targetEnd=this._target.clone(),this._focalOffset=new yt.Vector3,this._focalOffsetEnd=this._focalOffset.clone(),this._spherical=new yt.Spherical().setFromVector3(Dt.copy(this._camera.position).applyQuaternion(this._yAxisUpSpace)),this._sphericalEnd=this._spherical.clone(),this._lastDistance=this._spherical.radius,this._zoom=this._camera.zoom,this._zoomEnd=this._zoom,this._lastZoom=this._zoom,this._nearPlaneCorners=[new yt.Vector3,new yt.Vector3,new yt.Vector3,new yt.Vector3],this._updateNearPlaneCorners(),this._boundary=new yt.Box3(new yt.Vector3(-1/0,-1/0,-1/0),new yt.Vector3(1/0,1/0,1/0)),this._cameraUp0=this._camera.up.clone(),this._target0=this._target.clone(),this._position0=this._camera.position.clone(),this._zoom0=this._zoom,this._focalOffset0=this._focalOffset.clone(),this._dollyControlCoord=new yt.Vector2,this.mouseButtons={left:le.ROTATE,middle:le.DOLLY,right:le.TRUCK,wheel:br(this._camera)?le.DOLLY:Ja(this._camera)?le.ZOOM:le.NONE},this.touches={one:le.TOUCH_ROTATE,two:br(this._camera)?le.TOUCH_DOLLY_TRUCK:Ja(this._camera)?le.TOUCH_ZOOM_TRUCK:le.NONE,three:le.TOUCH_TRUCK};const o=new yt.Vector2,c=new yt.Vector2,u=new yt.Vector2,d=T=>{if(!this._enabled||!this._domElement)return;if(this._interactiveArea.left!==0||this._interactiveArea.top!==0||this._interactiveArea.width!==1||this._interactiveArea.height!==1){const L=this._domElement.getBoundingClientRect(),N=T.clientX/L.width,z=T.clientY/L.height;if(N<this._interactiveArea.left||N>this._interactiveArea.right||z<this._interactiveArea.top||z>this._interactiveArea.bottom)return}const D=T.pointerType!=="mouse"?null:(T.buttons&An.LEFT)===An.LEFT?An.LEFT:(T.buttons&An.MIDDLE)===An.MIDDLE?An.MIDDLE:(T.buttons&An.RIGHT)===An.RIGHT?An.RIGHT:null;if(D!==null){const L=this._findPointerByMouseButton(D);L&&this._disposePointer(L)}if((T.buttons&An.LEFT)===An.LEFT&&this._lockedPointer)return;const U={pointerId:T.pointerId,clientX:T.clientX,clientY:T.clientY,deltaX:0,deltaY:0,mouseButton:D};this._activePointers.push(U),this._domElement.ownerDocument.removeEventListener("pointermove",h,{passive:!1}),this._domElement.ownerDocument.removeEventListener("pointerup",g),this._domElement.ownerDocument.addEventListener("pointermove",h,{passive:!1}),this._domElement.ownerDocument.addEventListener("pointerup",g),this._isDragging=!0,M(T)},h=T=>{T.cancelable&&T.preventDefault();const D=T.pointerId,U=this._lockedPointer||this._findPointerById(D);if(U){if(U.clientX=T.clientX,U.clientY=T.clientY,U.deltaX=T.movementX,U.deltaY=T.movementY,this._state=0,T.pointerType==="touch")switch(this._activePointers.length){case 1:this._state=this.touches.one;break;case 2:this._state=this.touches.two;break;case 3:this._state=this.touches.three;break}else(!this._isDragging&&this._lockedPointer||this._isDragging&&(T.buttons&An.LEFT)===An.LEFT)&&(this._state=this._state|this.mouseButtons.left),this._isDragging&&(T.buttons&An.MIDDLE)===An.MIDDLE&&(this._state=this._state|this.mouseButtons.middle),this._isDragging&&(T.buttons&An.RIGHT)===An.RIGHT&&(this._state=this._state|this.mouseButtons.right);R()}},g=T=>{const D=this._findPointerById(T.pointerId);if(!(D&&D===this._lockedPointer)){if(D&&this._disposePointer(D),T.pointerType==="touch")switch(this._activePointers.length){case 0:this._state=le.NONE;break;case 1:this._state=this.touches.one;break;case 2:this._state=this.touches.two;break;case 3:this._state=this.touches.three;break}else this._state=le.NONE;C()}};let _=-1;const m=T=>{if(!this._domElement||!this._enabled||this.mouseButtons.wheel===le.NONE)return;if(this._interactiveArea.left!==0||this._interactiveArea.top!==0||this._interactiveArea.width!==1||this._interactiveArea.height!==1){const P=this._domElement.getBoundingClientRect(),x=T.clientX/P.width,y=T.clientY/P.height;if(x<this._interactiveArea.left||x>this._interactiveArea.right||y<this._interactiveArea.top||y>this._interactiveArea.bottom)return}if(T.preventDefault(),this.dollyToCursor||this.mouseButtons.wheel===le.ROTATE||this.mouseButtons.wheel===le.TRUCK){const P=performance.now();_-P<1e3&&this._getClientRect(this._elementRect),_=P}const D=z2?-1:-3,U=T.deltaMode===1&&!T.ctrlKey?T.deltaY/D:T.deltaY/(D*10),L=this.dollyToCursor?(T.clientX-this._elementRect.x)/this._elementRect.width*2-1:0,N=this.dollyToCursor?(T.clientY-this._elementRect.y)/this._elementRect.height*-2+1:0;switch(T.ctrlKey?le.ZOOM:this.mouseButtons.wheel){case le.ROTATE:{this._rotateInternal(T.deltaX,T.deltaY),this._isUserControllingRotate=!0;break}case le.TRUCK:{this._truckInternal(T.deltaX,T.deltaY,!1,!1),this._isUserControllingTruck=!0;break}case le.SCREEN_PAN:{this._truckInternal(T.deltaX,T.deltaY,!1,!0),this._isUserControllingTruck=!0;break}case le.OFFSET:{this._truckInternal(T.deltaX,T.deltaY,!0,!1),this._isUserControllingOffset=!0;break}case le.DOLLY:{this._dollyInternal(-U,L,N),this._isUserControllingDolly=!0;break}case le.ZOOM:{this._zoomInternal(-U,L,N),this._isUserControllingZoom=!0;break}}this.dispatchEvent({type:"control"})},E=T=>{if(!(!this._domElement||!this._enabled)){if(this.mouseButtons.right===vd.ACTION.NONE){const D=T instanceof PointerEvent?T.pointerId:0,U=this._findPointerById(D);U&&this._disposePointer(U),this._domElement.ownerDocument.removeEventListener("pointermove",h,{passive:!1}),this._domElement.ownerDocument.removeEventListener("pointerup",g);return}T.preventDefault()}},M=T=>{if(!this._enabled)return;if(cf(this._activePointers,_i),this._getClientRect(this._elementRect),o.copy(_i),c.copy(_i),this._activePointers.length>=2){const U=_i.x-this._activePointers[1].clientX,L=_i.y-this._activePointers[1].clientY,N=Math.sqrt(U*U+L*L);u.set(0,N);const z=(this._activePointers[0].clientX+this._activePointers[1].clientX)*.5,P=(this._activePointers[0].clientY+this._activePointers[1].clientY)*.5;c.set(z,P)}if(this._state=0,!T)this._lockedPointer&&(this._state=this._state|this.mouseButtons.left);else if("pointerType"in T&&T.pointerType==="touch")switch(this._activePointers.length){case 1:this._state=this.touches.one;break;case 2:this._state=this.touches.two;break;case 3:this._state=this.touches.three;break}else!this._lockedPointer&&(T.buttons&An.LEFT)===An.LEFT&&(this._state=this._state|this.mouseButtons.left),(T.buttons&An.MIDDLE)===An.MIDDLE&&(this._state=this._state|this.mouseButtons.middle),(T.buttons&An.RIGHT)===An.RIGHT&&(this._state=this._state|this.mouseButtons.right);((this._state&le.ROTATE)===le.ROTATE||(this._state&le.TOUCH_ROTATE)===le.TOUCH_ROTATE||(this._state&le.TOUCH_DOLLY_ROTATE)===le.TOUCH_DOLLY_ROTATE||(this._state&le.TOUCH_ZOOM_ROTATE)===le.TOUCH_ZOOM_ROTATE)&&(this._sphericalEnd.theta=this._spherical.theta,this._sphericalEnd.phi=this._spherical.phi,this._thetaVelocity.value=0,this._phiVelocity.value=0),((this._state&le.TRUCK)===le.TRUCK||(this._state&le.SCREEN_PAN)===le.SCREEN_PAN||(this._state&le.TOUCH_TRUCK)===le.TOUCH_TRUCK||(this._state&le.TOUCH_SCREEN_PAN)===le.TOUCH_SCREEN_PAN||(this._state&le.TOUCH_DOLLY_TRUCK)===le.TOUCH_DOLLY_TRUCK||(this._state&le.TOUCH_DOLLY_SCREEN_PAN)===le.TOUCH_DOLLY_SCREEN_PAN||(this._state&le.TOUCH_ZOOM_TRUCK)===le.TOUCH_ZOOM_TRUCK||(this._state&le.TOUCH_ZOOM_SCREEN_PAN)===le.TOUCH_DOLLY_SCREEN_PAN)&&(this._targetEnd.copy(this._target),this._targetVelocity.set(0,0,0)),((this._state&le.DOLLY)===le.DOLLY||(this._state&le.TOUCH_DOLLY)===le.TOUCH_DOLLY||(this._state&le.TOUCH_DOLLY_TRUCK)===le.TOUCH_DOLLY_TRUCK||(this._state&le.TOUCH_DOLLY_SCREEN_PAN)===le.TOUCH_DOLLY_SCREEN_PAN||(this._state&le.TOUCH_DOLLY_OFFSET)===le.TOUCH_DOLLY_OFFSET||(this._state&le.TOUCH_DOLLY_ROTATE)===le.TOUCH_DOLLY_ROTATE)&&(this._sphericalEnd.radius=this._spherical.radius,this._radiusVelocity.value=0),((this._state&le.ZOOM)===le.ZOOM||(this._state&le.TOUCH_ZOOM)===le.TOUCH_ZOOM||(this._state&le.TOUCH_ZOOM_TRUCK)===le.TOUCH_ZOOM_TRUCK||(this._state&le.TOUCH_ZOOM_SCREEN_PAN)===le.TOUCH_ZOOM_SCREEN_PAN||(this._state&le.TOUCH_ZOOM_OFFSET)===le.TOUCH_ZOOM_OFFSET||(this._state&le.TOUCH_ZOOM_ROTATE)===le.TOUCH_ZOOM_ROTATE)&&(this._zoomEnd=this._zoom,this._zoomVelocity.value=0),((this._state&le.OFFSET)===le.OFFSET||(this._state&le.TOUCH_OFFSET)===le.TOUCH_OFFSET||(this._state&le.TOUCH_DOLLY_OFFSET)===le.TOUCH_DOLLY_OFFSET||(this._state&le.TOUCH_ZOOM_OFFSET)===le.TOUCH_ZOOM_OFFSET)&&(this._focalOffsetEnd.copy(this._focalOffset),this._focalOffsetVelocity.set(0,0,0)),this.dispatchEvent({type:"controlstart"})},R=()=>{if(!this._enabled||!this._dragNeedsUpdate)return;this._dragNeedsUpdate=!1,cf(this._activePointers,_i);const D=this._domElement&&this._domElement.ownerDocument.pointerLockElement===this._domElement?this._lockedPointer||this._activePointers[0]:null,U=D?-D.deltaX:c.x-_i.x,L=D?-D.deltaY:c.y-_i.y;if(c.copy(_i),((this._state&le.ROTATE)===le.ROTATE||(this._state&le.TOUCH_ROTATE)===le.TOUCH_ROTATE||(this._state&le.TOUCH_DOLLY_ROTATE)===le.TOUCH_DOLLY_ROTATE||(this._state&le.TOUCH_ZOOM_ROTATE)===le.TOUCH_ZOOM_ROTATE)&&(this._rotateInternal(U,L),this._isUserControllingRotate=!0),(this._state&le.DOLLY)===le.DOLLY||(this._state&le.ZOOM)===le.ZOOM){const N=this.dollyToCursor?(o.x-this._elementRect.x)/this._elementRect.width*2-1:0,z=this.dollyToCursor?(o.y-this._elementRect.y)/this._elementRect.height*-2+1:0,P=this.dollyDragInverted?-1:1;(this._state&le.DOLLY)===le.DOLLY?(this._dollyInternal(P*L*bl,N,z),this._isUserControllingDolly=!0):(this._zoomInternal(P*L*bl,N,z),this._isUserControllingZoom=!0)}if((this._state&le.TOUCH_DOLLY)===le.TOUCH_DOLLY||(this._state&le.TOUCH_ZOOM)===le.TOUCH_ZOOM||(this._state&le.TOUCH_DOLLY_TRUCK)===le.TOUCH_DOLLY_TRUCK||(this._state&le.TOUCH_ZOOM_TRUCK)===le.TOUCH_ZOOM_TRUCK||(this._state&le.TOUCH_DOLLY_SCREEN_PAN)===le.TOUCH_DOLLY_SCREEN_PAN||(this._state&le.TOUCH_ZOOM_SCREEN_PAN)===le.TOUCH_ZOOM_SCREEN_PAN||(this._state&le.TOUCH_DOLLY_OFFSET)===le.TOUCH_DOLLY_OFFSET||(this._state&le.TOUCH_ZOOM_OFFSET)===le.TOUCH_ZOOM_OFFSET||(this._state&le.TOUCH_DOLLY_ROTATE)===le.TOUCH_DOLLY_ROTATE||(this._state&le.TOUCH_ZOOM_ROTATE)===le.TOUCH_ZOOM_ROTATE){const N=_i.x-this._activePointers[1].clientX,z=_i.y-this._activePointers[1].clientY,P=Math.sqrt(N*N+z*z),x=u.y-P;u.set(0,P);const y=this.dollyToCursor?(c.x-this._elementRect.x)/this._elementRect.width*2-1:0,B=this.dollyToCursor?(c.y-this._elementRect.y)/this._elementRect.height*-2+1:0;(this._state&le.TOUCH_DOLLY)===le.TOUCH_DOLLY||(this._state&le.TOUCH_DOLLY_ROTATE)===le.TOUCH_DOLLY_ROTATE||(this._state&le.TOUCH_DOLLY_TRUCK)===le.TOUCH_DOLLY_TRUCK||(this._state&le.TOUCH_DOLLY_SCREEN_PAN)===le.TOUCH_DOLLY_SCREEN_PAN||(this._state&le.TOUCH_DOLLY_OFFSET)===le.TOUCH_DOLLY_OFFSET?(this._dollyInternal(x*bl,y,B),this._isUserControllingDolly=!0):(this._zoomInternal(x*bl,y,B),this._isUserControllingZoom=!0)}((this._state&le.TRUCK)===le.TRUCK||(this._state&le.TOUCH_TRUCK)===le.TOUCH_TRUCK||(this._state&le.TOUCH_DOLLY_TRUCK)===le.TOUCH_DOLLY_TRUCK||(this._state&le.TOUCH_ZOOM_TRUCK)===le.TOUCH_ZOOM_TRUCK)&&(this._truckInternal(U,L,!1,!1),this._isUserControllingTruck=!0),((this._state&le.SCREEN_PAN)===le.SCREEN_PAN||(this._state&le.TOUCH_SCREEN_PAN)===le.TOUCH_SCREEN_PAN||(this._state&le.TOUCH_DOLLY_SCREEN_PAN)===le.TOUCH_DOLLY_SCREEN_PAN||(this._state&le.TOUCH_ZOOM_SCREEN_PAN)===le.TOUCH_ZOOM_SCREEN_PAN)&&(this._truckInternal(U,L,!1,!0),this._isUserControllingTruck=!0),((this._state&le.OFFSET)===le.OFFSET||(this._state&le.TOUCH_OFFSET)===le.TOUCH_OFFSET||(this._state&le.TOUCH_DOLLY_OFFSET)===le.TOUCH_DOLLY_OFFSET||(this._state&le.TOUCH_ZOOM_OFFSET)===le.TOUCH_ZOOM_OFFSET)&&(this._truckInternal(U,L,!0,!1),this._isUserControllingOffset=!0),this.dispatchEvent({type:"control"})},C=()=>{cf(this._activePointers,_i),c.copy(_i),this._dragNeedsUpdate=!1,(this._activePointers.length===0||this._activePointers.length===1&&this._activePointers[0]===this._lockedPointer)&&(this._isDragging=!1),this._activePointers.length===0&&this._domElement&&(this._domElement.ownerDocument.removeEventListener("pointermove",h,{passive:!1}),this._domElement.ownerDocument.removeEventListener("pointerup",g),this.dispatchEvent({type:"controlend"}))};this.lockPointer=()=>{!this._enabled||!this._domElement||(this.cancel(),this._lockedPointer={pointerId:-1,clientX:0,clientY:0,deltaX:0,deltaY:0,mouseButton:null},this._activePointers.push(this._lockedPointer),this._domElement.ownerDocument.removeEventListener("pointermove",h,{passive:!1}),this._domElement.ownerDocument.removeEventListener("pointerup",g),this._domElement.requestPointerLock(),this._domElement.ownerDocument.addEventListener("pointerlockchange",S),this._domElement.ownerDocument.addEventListener("pointerlockerror",v),this._domElement.ownerDocument.addEventListener("pointermove",h,{passive:!1}),this._domElement.ownerDocument.addEventListener("pointerup",g),M())},this.unlockPointer=()=>{var T,D,U;this._lockedPointer!==null&&(this._disposePointer(this._lockedPointer),this._lockedPointer=null),(T=this._domElement)==null||T.ownerDocument.exitPointerLock(),(D=this._domElement)==null||D.ownerDocument.removeEventListener("pointerlockchange",S),(U=this._domElement)==null||U.ownerDocument.removeEventListener("pointerlockerror",v),this.cancel()};const S=()=>{this._domElement&&this._domElement.ownerDocument.pointerLockElement===this._domElement||this.unlockPointer()},v=()=>{this.unlockPointer()};this._addAllEventListeners=T=>{this._domElement=T,this._domElement.style.touchAction="none",this._domElement.style.userSelect="none",this._domElement.style.webkitUserSelect="none",this._domElement.addEventListener("pointerdown",d),this._domElement.addEventListener("pointercancel",g),this._domElement.addEventListener("wheel",m,{passive:!1}),this._domElement.addEventListener("contextmenu",E)},this._removeAllEventListeners=()=>{this._domElement&&(this._domElement.style.touchAction="",this._domElement.style.userSelect="",this._domElement.style.webkitUserSelect="",this._domElement.removeEventListener("pointerdown",d),this._domElement.removeEventListener("pointercancel",g),this._domElement.removeEventListener("wheel",m,{passive:!1}),this._domElement.removeEventListener("contextmenu",E),this._domElement.ownerDocument.removeEventListener("pointermove",h,{passive:!1}),this._domElement.ownerDocument.removeEventListener("pointerup",g),this._domElement.ownerDocument.removeEventListener("pointerlockchange",S),this._domElement.ownerDocument.removeEventListener("pointerlockerror",v))},this.cancel=()=>{this._state!==le.NONE&&(this._state=le.NONE,this._activePointers.length=0,C())},s&&this.connect(s),this.update(0)}static install(i){yt=i.THREE,hv=Object.freeze(new yt.Vector3(0,0,0)),Al=Object.freeze(new yt.Vector3(0,1,0)),ff=Object.freeze(new yt.Vector3(0,0,1)),_i=new yt.Vector2,Dt=new yt.Vector3,Qt=new yt.Vector3,Es=new yt.Vector3,lo=new yt.Vector3,ha=new yt.Vector3,pa=new yt.Vector3,Ar=new yt.Vector3,pv=new yt.Vector3,mv=new yt.Vector3,Ni=new yt.Spherical,Ss=new yt.Spherical,xs=new yt.Box3,vv=new yt.Box3,df=new yt.Sphere,gv=new yt.Quaternion,hf=new yt.Quaternion,pf=new yt.Matrix4,Rl=new yt.Raycaster}static get ACTION(){return le}set verticalDragToForward(i){console.warn("camera-controls: `verticalDragToForward` was removed. Use `mouseButtons.left = CameraControls.ACTION.SCREEN_PAN` instead.")}get camera(){return this._camera}set camera(i){this._camera=i,this.updateCameraUp(),this._camera.updateProjectionMatrix(),this._updateNearPlaneCorners(),this._needsUpdate=!0}get enabled(){return this._enabled}set enabled(i){this._enabled=i,this._domElement&&(i?(this._domElement.style.touchAction="none",this._domElement.style.userSelect="none",this._domElement.style.webkitUserSelect="none"):(this.cancel(),this._domElement.style.touchAction="",this._domElement.style.userSelect="",this._domElement.style.webkitUserSelect=""))}get active(){return!this._hasRested}get currentAction(){return this._state}get distance(){return this._spherical.radius}set distance(i){this._spherical.radius===i&&this._sphericalEnd.radius===i||(this._spherical.radius=i,this._sphericalEnd.radius=i,this._needsUpdate=!0)}get azimuthAngle(){return this._spherical.theta}set azimuthAngle(i){this._spherical.theta===i&&this._sphericalEnd.theta===i||(this._spherical.theta=i,this._sphericalEnd.theta=i,this._needsUpdate=!0)}get polarAngle(){return this._spherical.phi}set polarAngle(i){this._spherical.phi===i&&this._sphericalEnd.phi===i||(this._spherical.phi=i,this._sphericalEnd.phi=i,this._needsUpdate=!0)}get boundaryEnclosesCamera(){return this._boundaryEnclosesCamera}set boundaryEnclosesCamera(i){this._boundaryEnclosesCamera=i,this._needsUpdate=!0}set interactiveArea(i){this._interactiveArea.width=aa(i.width,0,1),this._interactiveArea.height=aa(i.height,0,1),this._interactiveArea.x=aa(i.x,0,1-this._interactiveArea.width),this._interactiveArea.y=aa(i.y,0,1-this._interactiveArea.height)}addEventListener(i,s){super.addEventListener(i,s)}removeEventListener(i,s){super.removeEventListener(i,s)}rotate(i,s,o=!1){return this.rotateTo(this._sphericalEnd.theta+i,this._sphericalEnd.phi+s,o)}rotateAzimuthTo(i,s=!1){return this.rotateTo(i,this._sphericalEnd.phi,s)}rotatePolarTo(i,s=!1){return this.rotateTo(this._sphericalEnd.theta,i,s)}rotateTo(i,s,o=!1){this._isUserControllingRotate=!1;const c=aa(i,this.minAzimuthAngle,this.maxAzimuthAngle),u=aa(s,this.minPolarAngle,this.maxPolarAngle);this._sphericalEnd.theta=c,this._sphericalEnd.phi=u,this._sphericalEnd.makeSafe(),this._needsUpdate=!0,o||(this._spherical.theta=this._sphericalEnd.theta,this._spherical.phi=this._sphericalEnd.phi);const d=!o||an(this._spherical.theta,this._sphericalEnd.theta,this.restThreshold)&&an(this._spherical.phi,this._sphericalEnd.phi,this.restThreshold);return this._createOnRestPromise(d)}dolly(i,s=!1){return this.dollyTo(this._sphericalEnd.radius-i,s)}dollyTo(i,s=!1){return this._isUserControllingDolly=!1,this._lastDollyDirection=_s.NONE,this._changedDolly=0,this._dollyToNoClamp(aa(i,this.minDistance,this.maxDistance),s)}_dollyToNoClamp(i,s=!1){const o=this._sphericalEnd.radius;if(this.colliderMeshes.length>=1){const d=this._collisionTest(),h=an(d,this._spherical.radius);if(!(o>i)&&h)return Promise.resolve();this._sphericalEnd.radius=Math.min(i,d)}else this._sphericalEnd.radius=i;this._needsUpdate=!0,s||(this._spherical.radius=this._sphericalEnd.radius);const u=!s||an(this._spherical.radius,this._sphericalEnd.radius,this.restThreshold);return this._createOnRestPromise(u)}dollyInFixed(i,s=!1){this._targetEnd.add(this._getCameraDirection(lo).multiplyScalar(i)),s||this._target.copy(this._targetEnd);const o=!s||an(this._target.x,this._targetEnd.x,this.restThreshold)&&an(this._target.y,this._targetEnd.y,this.restThreshold)&&an(this._target.z,this._targetEnd.z,this.restThreshold);return this._createOnRestPromise(o)}zoom(i,s=!1){return this.zoomTo(this._zoomEnd+i,s)}zoomTo(i,s=!1){this._isUserControllingZoom=!1,this._zoomEnd=aa(i,this.minZoom,this.maxZoom),this._needsUpdate=!0,s||(this._zoom=this._zoomEnd);const o=!s||an(this._zoom,this._zoomEnd,this.restThreshold);return this._changedZoom=0,this._createOnRestPromise(o)}pan(i,s,o=!1){return console.warn("`pan` has been renamed to `truck`"),this.truck(i,s,o)}truck(i,s,o=!1){this._camera.updateMatrix(),ha.setFromMatrixColumn(this._camera.matrix,0),pa.setFromMatrixColumn(this._camera.matrix,1),ha.multiplyScalar(i),pa.multiplyScalar(-s);const c=Dt.copy(ha).add(pa),u=Qt.copy(this._targetEnd).add(c);return this.moveTo(u.x,u.y,u.z,o)}forward(i,s=!1){Dt.setFromMatrixColumn(this._camera.matrix,0),Dt.crossVectors(this._camera.up,Dt),Dt.multiplyScalar(i);const o=Qt.copy(this._targetEnd).add(Dt);return this.moveTo(o.x,o.y,o.z,s)}elevate(i,s=!1){return Dt.copy(this._camera.up).multiplyScalar(i),this.moveTo(this._targetEnd.x+Dt.x,this._targetEnd.y+Dt.y,this._targetEnd.z+Dt.z,s)}moveTo(i,s,o,c=!1){this._isUserControllingTruck=!1;const u=Dt.set(i,s,o).sub(this._targetEnd);this._encloseToBoundary(this._targetEnd,u,this.boundaryFriction),this._needsUpdate=!0,c||this._target.copy(this._targetEnd);const d=!c||an(this._target.x,this._targetEnd.x,this.restThreshold)&&an(this._target.y,this._targetEnd.y,this.restThreshold)&&an(this._target.z,this._targetEnd.z,this.restThreshold);return this._createOnRestPromise(d)}lookInDirectionOf(i,s,o,c=!1){const h=Dt.set(i,s,o).sub(this._targetEnd).normalize().multiplyScalar(-this._sphericalEnd.radius).add(this._targetEnd);return this.setPosition(h.x,h.y,h.z,c)}fitToBox(i,s,{cover:o=!1,paddingLeft:c=0,paddingRight:u=0,paddingBottom:d=0,paddingTop:h=0}={}){const g=[],_=i.isBox3?xs.copy(i):xs.setFromObject(i);_.isEmpty()&&(console.warn("camera-controls: fitTo() cannot be used with an empty box. Aborting"),Promise.resolve());const m=fv(this._sphericalEnd.theta,uv),E=fv(this._sphericalEnd.phi,uv);g.push(this.rotateTo(m,E,s));const M=Dt.setFromSpherical(this._sphericalEnd).normalize(),R=gv.setFromUnitVectors(M,ff),C=an(Math.abs(M.y),1);C&&R.multiply(hf.setFromAxisAngle(Al,m)),R.multiply(this._yAxisUpSpaceInverse);const S=vv.makeEmpty();Qt.copy(_.min).applyQuaternion(R),S.expandByPoint(Qt),Qt.copy(_.min).setX(_.max.x).applyQuaternion(R),S.expandByPoint(Qt),Qt.copy(_.min).setY(_.max.y).applyQuaternion(R),S.expandByPoint(Qt),Qt.copy(_.max).setZ(_.min.z).applyQuaternion(R),S.expandByPoint(Qt),Qt.copy(_.min).setZ(_.max.z).applyQuaternion(R),S.expandByPoint(Qt),Qt.copy(_.max).setY(_.min.y).applyQuaternion(R),S.expandByPoint(Qt),Qt.copy(_.max).setX(_.min.x).applyQuaternion(R),S.expandByPoint(Qt),Qt.copy(_.max).applyQuaternion(R),S.expandByPoint(Qt),S.min.x-=c,S.min.y-=d,S.max.x+=u,S.max.y+=h,R.setFromUnitVectors(ff,M),C&&R.premultiply(hf.invert()),R.premultiply(this._yAxisUpSpace);const v=S.getSize(Dt),T=S.getCenter(Qt).applyQuaternion(R);if(br(this._camera)){const D=this.getDistanceToFitBox(v.x,v.y,v.z,o);g.push(this.moveTo(T.x,T.y,T.z,s)),g.push(this.dollyTo(D,s)),g.push(this.setFocalOffset(0,0,0,s))}else if(Ja(this._camera)){const D=this._camera,U=D.right-D.left,L=D.top-D.bottom,N=o?Math.max(U/v.x,L/v.y):Math.min(U/v.x,L/v.y);g.push(this.moveTo(T.x,T.y,T.z,s)),g.push(this.zoomTo(N,s)),g.push(this.setFocalOffset(0,0,0,s))}return Promise.all(g)}fitToSphere(i,s){const o=[],u="isObject3D"in i?vd.createBoundingSphere(i,df):df.copy(i);if(o.push(this.moveTo(u.center.x,u.center.y,u.center.z,s)),br(this._camera)){const d=this.getDistanceToFitSphere(u.radius);o.push(this.dollyTo(d,s))}else if(Ja(this._camera)){const d=this._camera.right-this._camera.left,h=this._camera.top-this._camera.bottom,g=2*u.radius,_=Math.min(d/g,h/g);o.push(this.zoomTo(_,s))}return o.push(this.setFocalOffset(0,0,0,s)),Promise.all(o)}setLookAt(i,s,o,c,u,d,h=!1){this._isUserControllingRotate=!1,this._isUserControllingDolly=!1,this._isUserControllingTruck=!1,this._lastDollyDirection=_s.NONE,this._changedDolly=0;const g=Qt.set(c,u,d),_=Dt.set(i,s,o);this._targetEnd.copy(g),this._sphericalEnd.setFromVector3(_.sub(g).applyQuaternion(this._yAxisUpSpace)),this._needsUpdate=!0,h||(this._target.copy(this._targetEnd),this._spherical.copy(this._sphericalEnd));const m=!h||an(this._target.x,this._targetEnd.x,this.restThreshold)&&an(this._target.y,this._targetEnd.y,this.restThreshold)&&an(this._target.z,this._targetEnd.z,this.restThreshold)&&an(this._spherical.theta,this._sphericalEnd.theta,this.restThreshold)&&an(this._spherical.phi,this._sphericalEnd.phi,this.restThreshold)&&an(this._spherical.radius,this._sphericalEnd.radius,this.restThreshold);return this._createOnRestPromise(m)}lerp(i,s,o,c=!1){this._isUserControllingRotate=!1,this._isUserControllingDolly=!1,this._isUserControllingTruck=!1,this._lastDollyDirection=_s.NONE,this._changedDolly=0;const u=Dt.set(...i.target);if("spherical"in i)Ni.set(...i.spherical);else{const E=Qt.set(...i.position);Ni.setFromVector3(E.sub(u).applyQuaternion(this._yAxisUpSpace))}const d=Es.set(...s.target);if("spherical"in s)Ss.set(...s.spherical);else{const E=Qt.set(...s.position);Ss.setFromVector3(E.sub(d).applyQuaternion(this._yAxisUpSpace))}this._targetEnd.copy(u.lerp(d,o));const h=Ss.theta-Ni.theta,g=Ss.phi-Ni.phi,_=Ss.radius-Ni.radius;this._sphericalEnd.set(Ni.radius+_*o,Ni.phi+g*o,Ni.theta+h*o),this._needsUpdate=!0,c||(this._target.copy(this._targetEnd),this._spherical.copy(this._sphericalEnd));const m=!c||an(this._target.x,this._targetEnd.x,this.restThreshold)&&an(this._target.y,this._targetEnd.y,this.restThreshold)&&an(this._target.z,this._targetEnd.z,this.restThreshold)&&an(this._spherical.theta,this._sphericalEnd.theta,this.restThreshold)&&an(this._spherical.phi,this._sphericalEnd.phi,this.restThreshold)&&an(this._spherical.radius,this._sphericalEnd.radius,this.restThreshold);return this._createOnRestPromise(m)}lerpLookAt(i,s,o,c,u,d,h,g,_,m,E,M,R,C=!1){return this.lerp({position:[i,s,o],target:[c,u,d]},{position:[h,g,_],target:[m,E,M]},R,C)}setPosition(i,s,o,c=!1){return this.setLookAt(i,s,o,this._targetEnd.x,this._targetEnd.y,this._targetEnd.z,c)}setTarget(i,s,o,c=!1){const u=this.getPosition(Dt),d=this.setLookAt(u.x,u.y,u.z,i,s,o,c);return this._sphericalEnd.phi=aa(this._sphericalEnd.phi,this.minPolarAngle,this.maxPolarAngle),d}setFocalOffset(i,s,o,c=!1){this._isUserControllingOffset=!1,this._focalOffsetEnd.set(i,s,o),this._needsUpdate=!0,c||this._focalOffset.copy(this._focalOffsetEnd);const u=!c||an(this._focalOffset.x,this._focalOffsetEnd.x,this.restThreshold)&&an(this._focalOffset.y,this._focalOffsetEnd.y,this.restThreshold)&&an(this._focalOffset.z,this._focalOffsetEnd.z,this.restThreshold);return this._createOnRestPromise(u)}setOrbitPoint(i,s,o){this._camera.updateMatrixWorld(),ha.setFromMatrixColumn(this._camera.matrixWorldInverse,0),pa.setFromMatrixColumn(this._camera.matrixWorldInverse,1),Ar.setFromMatrixColumn(this._camera.matrixWorldInverse,2);const c=Dt.set(i,s,o),u=c.distanceTo(this._camera.position),d=c.sub(this._camera.position);ha.multiplyScalar(d.x),pa.multiplyScalar(d.y),Ar.multiplyScalar(d.z),Dt.copy(ha).add(pa).add(Ar),Dt.z=Dt.z+u,this.dollyTo(u,!1),this.setFocalOffset(-Dt.x,Dt.y,-Dt.z,!1),this.moveTo(i,s,o,!1)}setBoundary(i){if(!i){this._boundary.min.set(-1/0,-1/0,-1/0),this._boundary.max.set(1/0,1/0,1/0),this._needsUpdate=!0;return}this._boundary.copy(i),this._boundary.clampPoint(this._targetEnd,this._targetEnd),this._needsUpdate=!0}setViewport(i,s,o,c){if(i===null){this._viewport=null;return}this._viewport=this._viewport||new yt.Vector4,typeof i=="number"?this._viewport.set(i,s,o,c):this._viewport.copy(i)}getDistanceToFitBox(i,s,o,c=!1){if(uf(this._camera,"getDistanceToFitBox"))return this._spherical.radius;const u=i/s,d=this._camera.getEffectiveFOV()*ro,h=this._camera.aspect;return((c?u>h:u<h)?s:i/h)*.5/Math.tan(d*.5)+o*.5}getDistanceToFitSphere(i){if(uf(this._camera,"getDistanceToFitSphere"))return this._spherical.radius;const s=this._camera.getEffectiveFOV()*ro,o=Math.atan(Math.tan(s*.5)*this._camera.aspect)*2,c=1<this._camera.aspect?s:o;return i/Math.sin(c*.5)}getTarget(i,s=!0){return(i&&i.isVector3?i:new yt.Vector3).copy(s?this._targetEnd:this._target)}getPosition(i,s=!0){return(i&&i.isVector3?i:new yt.Vector3).setFromSpherical(s?this._sphericalEnd:this._spherical).applyQuaternion(this._yAxisUpSpaceInverse).add(s?this._targetEnd:this._target)}getSpherical(i,s=!0){return(i||new yt.Spherical).copy(s?this._sphericalEnd:this._spherical)}getFocalOffset(i,s=!0){return(i&&i.isVector3?i:new yt.Vector3).copy(s?this._focalOffsetEnd:this._focalOffset)}normalizeRotations(){return this._sphericalEnd.theta=(this._sphericalEnd.theta%Ka+Ka)%Ka,this._sphericalEnd.theta>Math.PI&&(this._sphericalEnd.theta-=Ka),this._spherical.theta+=Ka*Math.round((this._sphericalEnd.theta-this._spherical.theta)/Ka),this}stop(){this._focalOffset.copy(this._focalOffsetEnd),this._target.copy(this._targetEnd),this._spherical.copy(this._sphericalEnd),this._zoom=this._zoomEnd}reset(i=!1){if(!an(this._camera.up.x,this._cameraUp0.x)||!an(this._camera.up.y,this._cameraUp0.y)||!an(this._camera.up.z,this._cameraUp0.z)){this._camera.up.copy(this._cameraUp0);const o=this.getPosition(Dt);this.updateCameraUp(),this.setPosition(o.x,o.y,o.z)}const s=[this.setLookAt(this._position0.x,this._position0.y,this._position0.z,this._target0.x,this._target0.y,this._target0.z,i),this.setFocalOffset(this._focalOffset0.x,this._focalOffset0.y,this._focalOffset0.z,i),this.zoomTo(this._zoom0,i)];return Promise.all(s)}saveState(){this._cameraUp0.copy(this._camera.up),this.getTarget(this._target0),this.getPosition(this._position0),this._zoom0=this._zoom,this._focalOffset0.copy(this._focalOffset)}updateCameraUp(){this._yAxisUpSpace.setFromUnitVectors(this._camera.up,Al),this._yAxisUpSpaceInverse.copy(this._yAxisUpSpace).invert()}applyCameraUp(){const i=Dt.subVectors(this._target,this._camera.position).normalize(),s=Qt.crossVectors(i,this._camera.up);this._camera.up.crossVectors(s,i).normalize(),this._camera.updateMatrixWorld();const o=this.getPosition(Dt);this.updateCameraUp(),this.setPosition(o.x,o.y,o.z)}update(i){const s=this._sphericalEnd.theta-this._spherical.theta,o=this._sphericalEnd.phi-this._spherical.phi,c=this._sphericalEnd.radius-this._spherical.radius,u=pv.subVectors(this._targetEnd,this._target),d=mv.subVectors(this._focalOffsetEnd,this._focalOffset),h=this._zoomEnd-this._zoom;if(gn(s))this._thetaVelocity.value=0,this._spherical.theta=this._sphericalEnd.theta;else{const E=this._isUserControllingRotate?this.draggingSmoothTime:this.smoothTime;this._spherical.theta=yl(this._spherical.theta,this._sphericalEnd.theta,this._thetaVelocity,E,1/0,i),this._needsUpdate=!0}if(gn(o))this._phiVelocity.value=0,this._spherical.phi=this._sphericalEnd.phi;else{const E=this._isUserControllingRotate?this.draggingSmoothTime:this.smoothTime;this._spherical.phi=yl(this._spherical.phi,this._sphericalEnd.phi,this._phiVelocity,E,1/0,i),this._needsUpdate=!0}if(gn(c))this._radiusVelocity.value=0,this._spherical.radius=this._sphericalEnd.radius;else{const E=this._isUserControllingDolly?this.draggingSmoothTime:this.smoothTime;this._spherical.radius=yl(this._spherical.radius,this._sphericalEnd.radius,this._radiusVelocity,E,this.maxSpeed,i),this._needsUpdate=!0}if(gn(u.x)&&gn(u.y)&&gn(u.z))this._targetVelocity.set(0,0,0),this._target.copy(this._targetEnd);else{const E=this._isUserControllingTruck?this.draggingSmoothTime:this.smoothTime;dv(this._target,this._targetEnd,this._targetVelocity,E,this.maxSpeed,i,this._target),this._needsUpdate=!0}if(gn(d.x)&&gn(d.y)&&gn(d.z))this._focalOffsetVelocity.set(0,0,0),this._focalOffset.copy(this._focalOffsetEnd);else{const E=this._isUserControllingOffset?this.draggingSmoothTime:this.smoothTime;dv(this._focalOffset,this._focalOffsetEnd,this._focalOffsetVelocity,E,this.maxSpeed,i,this._focalOffset),this._needsUpdate=!0}if(gn(h))this._zoomVelocity.value=0,this._zoom=this._zoomEnd;else{const E=this._isUserControllingZoom?this.draggingSmoothTime:this.smoothTime;this._zoom=yl(this._zoom,this._zoomEnd,this._zoomVelocity,E,1/0,i)}if(this.dollyToCursor){if(br(this._camera)&&this._changedDolly!==0){const E=this._spherical.radius-this._lastDistance,M=this._camera,R=this._getCameraDirection(lo),C=Dt.copy(R).cross(M.up).normalize();C.lengthSq()===0&&(C.x=1);const S=Qt.crossVectors(C,R),v=this._sphericalEnd.radius*Math.tan(M.getEffectiveFOV()*ro*.5),D=(this._sphericalEnd.radius-E-this._sphericalEnd.radius)/this._sphericalEnd.radius,U=Es.copy(this._targetEnd).add(C.multiplyScalar(this._dollyControlCoord.x*v*M.aspect)).add(S.multiplyScalar(this._dollyControlCoord.y*v)),L=Dt.copy(this._targetEnd).lerp(U,D),N=this._lastDollyDirection===_s.IN&&this._spherical.radius<=this.minDistance,z=this._lastDollyDirection===_s.OUT&&this.maxDistance<=this._spherical.radius;if(this.infinityDolly&&(N||z)){this._sphericalEnd.radius-=E,this._spherical.radius-=E;const x=Qt.copy(R).multiplyScalar(-E);L.add(x)}this._boundary.clampPoint(L,L);const P=Qt.subVectors(L,this._targetEnd);this._targetEnd.copy(L),this._target.add(P),this._changedDolly-=E,gn(this._changedDolly)&&(this._changedDolly=0)}else if(Ja(this._camera)&&this._changedZoom!==0){const E=this._zoom-this._lastZoom,M=this._camera,R=Dt.set(this._dollyControlCoord.x,this._dollyControlCoord.y,(M.near+M.far)/(M.near-M.far)).unproject(M),C=Qt.set(0,0,-1).applyQuaternion(M.quaternion),S=Es.copy(R).add(C.multiplyScalar(-R.dot(M.up))),T=-(this._zoom-E-this._zoom)/this._zoom,D=this._getCameraDirection(lo),U=this._targetEnd.dot(D),L=Dt.copy(this._targetEnd).lerp(S,T),N=L.dot(D),z=D.multiplyScalar(N-U);L.sub(z),this._boundary.clampPoint(L,L);const P=Qt.subVectors(L,this._targetEnd);this._targetEnd.copy(L),this._target.add(P),this._changedZoom-=E,gn(this._changedZoom)&&(this._changedZoom=0)}}this._camera.zoom!==this._zoom&&(this._camera.zoom=this._zoom,this._camera.updateProjectionMatrix(),this._updateNearPlaneCorners(),this._needsUpdate=!0),this._dragNeedsUpdate=!0;const g=this._collisionTest();this._spherical.radius=Math.min(this._spherical.radius,g),this._spherical.makeSafe(),this._camera.position.setFromSpherical(this._spherical).applyQuaternion(this._yAxisUpSpaceInverse).add(this._target),this._camera.lookAt(this._target),(!gn(this._focalOffset.x)||!gn(this._focalOffset.y)||!gn(this._focalOffset.z))&&(this._camera.matrix.compose(this._camera.position,this._camera.quaternion,this._camera.scale),ha.setFromMatrixColumn(this._camera.matrix,0),pa.setFromMatrixColumn(this._camera.matrix,1),Ar.setFromMatrixColumn(this._camera.matrix,2),ha.multiplyScalar(this._focalOffset.x),pa.multiplyScalar(-this._focalOffset.y),Ar.multiplyScalar(this._focalOffset.z),Dt.copy(ha).add(pa).add(Ar),this._camera.position.add(Dt),this._camera.updateMatrixWorld()),this._boundaryEnclosesCamera&&this._encloseToBoundary(this._camera.position.copy(this._target),Dt.setFromSpherical(this._spherical).applyQuaternion(this._yAxisUpSpaceInverse),1);const m=this._needsUpdate;return m&&!this._updatedLastTime?(this._hasRested=!1,this.dispatchEvent({type:"wake"}),this.dispatchEvent({type:"update"})):m?(this.dispatchEvent({type:"update"}),gn(s,this.restThreshold)&&gn(o,this.restThreshold)&&gn(c,this.restThreshold)&&gn(u.x,this.restThreshold)&&gn(u.y,this.restThreshold)&&gn(u.z,this.restThreshold)&&gn(d.x,this.restThreshold)&&gn(d.y,this.restThreshold)&&gn(d.z,this.restThreshold)&&gn(h,this.restThreshold)&&!this._hasRested&&(this._hasRested=!0,this.dispatchEvent({type:"rest"}))):!m&&this._updatedLastTime&&this.dispatchEvent({type:"sleep"}),this._lastDistance=this._spherical.radius,this._lastZoom=this._zoom,this._updatedLastTime=m,this._needsUpdate=!1,m}toJSON(){return JSON.stringify({enabled:this._enabled,minDistance:this.minDistance,maxDistance:so(this.maxDistance),minZoom:this.minZoom,maxZoom:so(this.maxZoom),minPolarAngle:this.minPolarAngle,maxPolarAngle:so(this.maxPolarAngle),minAzimuthAngle:so(this.minAzimuthAngle),maxAzimuthAngle:so(this.maxAzimuthAngle),smoothTime:this.smoothTime,draggingSmoothTime:this.draggingSmoothTime,dollySpeed:this.dollySpeed,truckSpeed:this.truckSpeed,dollyToCursor:this.dollyToCursor,target:this._targetEnd.toArray(),position:Dt.setFromSpherical(this._sphericalEnd).add(this._targetEnd).toArray(),zoom:this._zoomEnd,focalOffset:this._focalOffsetEnd.toArray(),target0:this._target0.toArray(),position0:this._position0.toArray(),zoom0:this._zoom0,focalOffset0:this._focalOffset0.toArray()})}fromJSON(i,s=!1){const o=JSON.parse(i);this.enabled=o.enabled,this.minDistance=o.minDistance,this.maxDistance=oo(o.maxDistance),this.minZoom=o.minZoom,this.maxZoom=oo(o.maxZoom),this.minPolarAngle=o.minPolarAngle,this.maxPolarAngle=oo(o.maxPolarAngle),this.minAzimuthAngle=oo(o.minAzimuthAngle),this.maxAzimuthAngle=oo(o.maxAzimuthAngle),this.smoothTime=o.smoothTime,this.draggingSmoothTime=o.draggingSmoothTime,this.dollySpeed=o.dollySpeed,this.truckSpeed=o.truckSpeed,this.dollyToCursor=o.dollyToCursor,this._target0.fromArray(o.target0),this._position0.fromArray(o.position0),this._zoom0=o.zoom0,this._focalOffset0.fromArray(o.focalOffset0),this.moveTo(o.target[0],o.target[1],o.target[2],s),Ni.setFromVector3(Dt.fromArray(o.position).sub(this._targetEnd).applyQuaternion(this._yAxisUpSpace)),this.rotateTo(Ni.theta,Ni.phi,s),this.dollyTo(Ni.radius,s),this.zoomTo(o.zoom,s),this.setFocalOffset(o.focalOffset[0],o.focalOffset[1],o.focalOffset[2],s),this._needsUpdate=!0}connect(i){if(this._domElement){console.warn("camera-controls is already connected.");return}i.setAttribute("data-camera-controls-version",H2),this._addAllEventListeners(i),this._getClientRect(this._elementRect)}disconnect(){this.cancel(),this._removeAllEventListeners(),this._domElement&&(this._domElement.removeAttribute("data-camera-controls-version"),this._domElement=void 0)}dispose(){this.removeAllEventListeners(),this.disconnect()}_getTargetDirection(i){return i.setFromSpherical(this._spherical).divideScalar(this._spherical.radius).applyQuaternion(this._yAxisUpSpaceInverse)}_getCameraDirection(i){return this._getTargetDirection(i).negate()}_findPointerById(i){return this._activePointers.find(s=>s.pointerId===i)}_findPointerByMouseButton(i){return this._activePointers.find(s=>s.mouseButton===i)}_disposePointer(i){this._activePointers.splice(this._activePointers.indexOf(i),1)}_encloseToBoundary(i,s,o){const c=s.lengthSq();if(c===0)return i;const u=Qt.copy(s).add(i),h=this._boundary.clampPoint(u,Es).sub(u),g=h.lengthSq();if(g===0)return i.add(s);if(g===c)return i;if(o===0)return i.add(s).add(h);{const _=1+o*g/s.dot(h);return i.add(Qt.copy(s).multiplyScalar(_)).add(h.multiplyScalar(1-o))}}_updateNearPlaneCorners(){if(br(this._camera)){const i=this._camera,s=i.near,o=i.getEffectiveFOV()*ro,c=Math.tan(o*.5)*s,u=c*i.aspect;this._nearPlaneCorners[0].set(-u,-c,0),this._nearPlaneCorners[1].set(u,-c,0),this._nearPlaneCorners[2].set(u,c,0),this._nearPlaneCorners[3].set(-u,c,0)}else if(Ja(this._camera)){const i=this._camera,s=1/i.zoom,o=i.left*s,c=i.right*s,u=i.top*s,d=i.bottom*s;this._nearPlaneCorners[0].set(o,u,0),this._nearPlaneCorners[1].set(c,u,0),this._nearPlaneCorners[2].set(c,d,0),this._nearPlaneCorners[3].set(o,d,0)}}_collisionTest(){let i=1/0;if(!(this.colliderMeshes.length>=1)||uf(this._camera,"_collisionTest"))return i;const o=this._getTargetDirection(lo);pf.lookAt(hv,o,this._camera.up);for(let c=0;c<4;c++){const u=Qt.copy(this._nearPlaneCorners[c]);u.applyMatrix4(pf);const d=Es.addVectors(this._target,u);Rl.set(d,o),Rl.far=this._spherical.radius+1;const h=Rl.intersectObjects(this.colliderMeshes);h.length!==0&&h[0].distance<i&&(i=h[0].distance)}return i}_getClientRect(i){if(!this._domElement)return;const s=this._domElement.getBoundingClientRect();return i.x=s.left,i.y=s.top,this._viewport?(i.x+=this._viewport.x,i.y+=s.height-this._viewport.w-this._viewport.y,i.width=this._viewport.z,i.height=this._viewport.w):(i.width=s.width,i.height=s.height),i}_createOnRestPromise(i){return i?Promise.resolve():(this._hasRested=!1,this.dispatchEvent({type:"transitionstart"}),new Promise(s=>{const o=()=>{this.removeEventListener("rest",o),s()};this.addEventListener("rest",o)}))}_addAllEventListeners(i){}_removeAllEventListeners(){}get dampingFactor(){return console.warn(".dampingFactor has been deprecated. use smoothTime (in seconds) instead."),0}set dampingFactor(i){console.warn(".dampingFactor has been deprecated. use smoothTime (in seconds) instead.")}get draggingDampingFactor(){return console.warn(".draggingDampingFactor has been deprecated. use draggingSmoothTime (in seconds) instead."),0}set draggingDampingFactor(i){console.warn(".draggingDampingFactor has been deprecated. use draggingSmoothTime (in seconds) instead.")}static createBoundingSphere(i,s=new yt.Sphere){const o=s,c=o.center;xs.makeEmpty(),i.traverseVisible(d=>{d.isMesh&&xs.expandByObject(d)}),xs.getCenter(c);let u=0;return i.traverseVisible(d=>{if(!d.isMesh)return;const h=d;if(!h.geometry)return;const g=h.geometry.clone();g.applyMatrix4(h.matrixWorld);const m=g.attributes.position;for(let E=0,M=m.count;E<M;E++)Dt.fromBufferAttribute(m,E),u=Math.max(u,c.distanceToSquared(Dt))}),o.radius=Math.sqrt(u),o}};const G2=X.forwardRef((e,a)=>{const{impl:i,camera:s,domElement:o,makeDefault:c,onControlStart:u,onControl:d,onControlEnd:h,onTransitionStart:g,onUpdate:_,onWake:m,onRest:E,onSleep:M,onStart:R,onEnd:C,onChange:S,regress:v,...T}=e,D=i??zl;X.useMemo(()=>{const k={Box3:Gd,MathUtils:{clamp:ln.clamp},Matrix4:ir,Quaternion:Yg,Raycaster:uc,Sphere:qg,Spherical:Zg,Vector2:Xt,Vector3:et,Vector4:qn};D.install({THREE:k}),Io({CameraControlsImpl:D})},[D]);const U=tn(k=>k.camera),L=tn(k=>k.gl),N=tn(k=>k.invalidate),z=tn(k=>k.events),P=tn(k=>k.setEvents),x=tn(k=>k.set),y=tn(k=>k.get),B=tn(k=>k.performance),Z=s||U,j=o||z.connected||L.domElement,W=X.useMemo(()=>new D(Z),[D,Z]);return Pn((k,G)=>{W.update(G)},-1),X.useEffect(()=>(W.connect(j),()=>void W.disconnect()),[j,W]),X.useEffect(()=>{function k(){N(),v&&B.regress()}const G=we=>{k(),u==null||u(we),R==null||R(we)},q=we=>{k(),d==null||d(we),S==null||S(we)},re=we=>{h==null||h(we),C==null||C(we)},fe=we=>{k(),g==null||g(we),S==null||S(we)},pe=we=>{k(),_==null||_(we),S==null||S(we)},_e=we=>{k(),m==null||m(we),S==null||S(we)},Me=we=>{E==null||E(we)},Ne=we=>{M==null||M(we)};return W.addEventListener("controlstart",G),W.addEventListener("control",q),W.addEventListener("controlend",re),W.addEventListener("transitionstart",fe),W.addEventListener("update",pe),W.addEventListener("wake",_e),W.addEventListener("rest",Me),W.addEventListener("sleep",Ne),()=>{W.removeEventListener("controlstart",G),W.removeEventListener("control",q),W.removeEventListener("controlend",re),W.removeEventListener("transitionstart",fe),W.removeEventListener("update",pe),W.removeEventListener("wake",_e),W.removeEventListener("rest",Me),W.removeEventListener("sleep",Ne)}},[W,N,P,v,B,u,d,h,g,_,m,E,M,S,R,C]),X.useEffect(()=>{if(c){const k=y().controls;return x({controls:W}),()=>x({controls:k})}},[c,W]),X.createElement("primitive",Cs({ref:a,object:W},T))}),L_=(e,a,i)=>{let s;switch(e){case Ln:s=new Uint8ClampedArray(a*i*4);break;case Un:s=new Uint16Array(a*i*4);break;case ga:s=new Uint32Array(a*i*4);break;case Cd:s=new Int8Array(a*i*4);break;case Ud:s=new Int16Array(a*i*4);break;case sc:s=new Int32Array(a*i*4);break;case zn:s=new Float32Array(a*i*4);break;default:throw new Error("Unsupported data type")}return s};let Cl;const V2=(e,a,i,s)=>{if(Cl!==void 0)return Cl;const o=new xn(1,1,s);a.setRenderTarget(o);const c=new Oi(new Ds,new zd({color:16777215}));a.render(c,i),a.setRenderTarget(null);const u=L_(e,o.width,o.height);return a.readRenderTargetPixels(o,0,0,o.width,o.height,u),o.dispose(),c.geometry.dispose(),c.material.dispose(),Cl=u[0]!==0,Cl};class th{constructor(a){Re(this,"_renderer");Re(this,"_rendererIsDisposable",!1);Re(this,"_material");Re(this,"_scene");Re(this,"_camera");Re(this,"_quad");Re(this,"_renderTarget");Re(this,"_width");Re(this,"_height");Re(this,"_type");Re(this,"_colorSpace");Re(this,"_supportsReadPixels",!0);Re(this,"render",()=>{this._renderer.setRenderTarget(this._renderTarget);try{this._renderer.render(this._scene,this._camera)}catch(a){throw this._renderer.setRenderTarget(null),a}this._renderer.setRenderTarget(null)});var s,o,c,u,d,h,g,_,m,E,M,R,C,S,v,T;this._width=a.width,this._height=a.height,this._type=a.type,this._colorSpace=a.colorSpace;const i={format:oi,depthBuffer:!1,stencilBuffer:!1,type:this._type,colorSpace:this._colorSpace,anisotropy:((s=a.renderTargetOptions)==null?void 0:s.anisotropy)!==void 0?(o=a.renderTargetOptions)==null?void 0:o.anisotropy:1,generateMipmaps:((c=a.renderTargetOptions)==null?void 0:c.generateMipmaps)!==void 0?(u=a.renderTargetOptions)==null?void 0:u.generateMipmaps:!1,magFilter:((d=a.renderTargetOptions)==null?void 0:d.magFilter)!==void 0?(h=a.renderTargetOptions)==null?void 0:h.magFilter:cn,minFilter:((g=a.renderTargetOptions)==null?void 0:g.minFilter)!==void 0?(_=a.renderTargetOptions)==null?void 0:_.minFilter:cn,samples:((m=a.renderTargetOptions)==null?void 0:m.samples)!==void 0?(E=a.renderTargetOptions)==null?void 0:E.samples:void 0,wrapS:((M=a.renderTargetOptions)==null?void 0:M.wrapS)!==void 0?(R=a.renderTargetOptions)==null?void 0:R.wrapS:Yi,wrapT:((C=a.renderTargetOptions)==null?void 0:C.wrapT)!==void 0?(S=a.renderTargetOptions)==null?void 0:S.wrapT:Yi};if(this._material=a.material,a.renderer?this._renderer=a.renderer:(this._renderer=th.instantiateRenderer(),this._rendererIsDisposable=!0),this._scene=new As,this._camera=new ar,this._camera.position.set(0,0,10),this._camera.left=-.5,this._camera.right=.5,this._camera.top=.5,this._camera.bottom=-.5,this._camera.updateProjectionMatrix(),!V2(this._type,this._renderer,this._camera,i)){let D;switch(this._type){case Un:D=this._renderer.extensions.has("EXT_color_buffer_float")?zn:void 0;break}D!==void 0?(console.warn(`This browser does not support reading pixels from ${this._type} RenderTargets, switching to ${zn}`),this._type=D):(this._supportsReadPixels=!1,console.warn("This browser dos not support toArray or toDataTexture, calls to those methods will result in an error thrown"))}this._quad=new Oi(new Ds,this._material),this._quad.geometry.computeBoundingBox(),this._scene.add(this._quad),this._renderTarget=new xn(this.width,this.height,i),this._renderTarget.texture.mapping=((v=a.renderTargetOptions)==null?void 0:v.mapping)!==void 0?(T=a.renderTargetOptions)==null?void 0:T.mapping:Ao}static instantiateRenderer(){const a=new Yd;return a.setSize(128,128),a}toArray(){if(!this._supportsReadPixels)throw new Error("Can't read pixels in this browser");const a=L_(this._type,this._width,this._height);return this._renderer.readRenderTargetPixels(this._renderTarget,0,0,this._width,this._height,a),a}toDataTexture(a){const i=new xd(this.toArray(),this.width,this.height,oi,this._type,(a==null?void 0:a.mapping)||Ao,(a==null?void 0:a.wrapS)||Yi,(a==null?void 0:a.wrapT)||Yi,(a==null?void 0:a.magFilter)||cn,(a==null?void 0:a.minFilter)||cn,(a==null?void 0:a.anisotropy)||1,oa);return i.generateMipmaps=(a==null?void 0:a.generateMipmaps)!==void 0?a==null?void 0:a.generateMipmaps:!1,i}disposeOnDemandRenderer(){this._renderer.setRenderTarget(null),this._rendererIsDisposable&&(this._renderer.dispose(),this._renderer.forceContextLoss())}dispose(a){this.disposeOnDemandRenderer(),a&&this.renderTarget.dispose(),this.material instanceof On&&Object.values(this.material.uniforms).forEach(i=>{i.value instanceof qi&&i.value.dispose()}),Object.values(this.material).forEach(i=>{i instanceof qi&&i.dispose()}),this.material.dispose(),this._quad.geometry.dispose()}get width(){return this._width}set width(a){this._width=a,this._renderTarget.setSize(this._width,this._height)}get height(){return this._height}set height(a){this._height=a,this._renderTarget.setSize(this._width,this._height)}get renderer(){return this._renderer}get renderTarget(){return this._renderTarget}set renderTarget(a){this._renderTarget=a,this._width=a.width,this._height=a.height}get material(){return this._material}get type(){return this._type}get colorSpace(){return this._colorSpace}}class O_ extends Error{}class P_ extends Error{}const co=(e,a,i)=>{const s=new RegExp(`${a}="([^"]*)"`,"i").exec(e);if(s)return s[1];const o=new RegExp(`<${a}[^>]*>([\\s\\S]*?)</${a}>`,"i").exec(e);if(o){const c=o[1].match(/<rdf:li>([^<]*)<\/rdf:li>/g);return c&&c.length===3?c.map(u=>u.replace(/<\/?rdf:li>/g,"")):o[1].trim()}if(i!==void 0)return i;throw new Error(`Can't find ${a} in gainmap metadata`)},X2=e=>{let a;typeof TextDecoder<"u"?a=new TextDecoder().decode(e):a=e.toString();let i=a.indexOf("<x:xmpmeta");for(;i!==-1;){const s=a.indexOf("x:xmpmeta>",i),o=a.slice(i,s+10);try{const c=co(o,"hdrgm:GainMapMin","0"),u=co(o,"hdrgm:GainMapMax"),d=co(o,"hdrgm:Gamma","1"),h=co(o,"hdrgm:OffsetSDR","0.015625"),g=co(o,"hdrgm:OffsetHDR","0.015625"),_=/hdrgm:HDRCapacityMin="([^"]*)"/.exec(o),m=_?_[1]:"0",E=/hdrgm:HDRCapacityMax="([^"]*)"/.exec(o);if(!E)throw new Error("Incomplete gainmap metadata");const M=E[1];return{gainMapMin:Array.isArray(c)?c.map(R=>parseFloat(R)):[parseFloat(c),parseFloat(c),parseFloat(c)],gainMapMax:Array.isArray(u)?u.map(R=>parseFloat(R)):[parseFloat(u),parseFloat(u),parseFloat(u)],gamma:Array.isArray(d)?d.map(R=>parseFloat(R)):[parseFloat(d),parseFloat(d),parseFloat(d)],offsetSdr:Array.isArray(h)?h.map(R=>parseFloat(R)):[parseFloat(h),parseFloat(h),parseFloat(h)],offsetHdr:Array.isArray(g)?g.map(R=>parseFloat(R)):[parseFloat(g),parseFloat(g),parseFloat(g)],hdrCapacityMin:parseFloat(m),hdrCapacityMax:parseFloat(M)}}catch{}i=a.indexOf("<x:xmpmeta",s)}};class W2{constructor(a){Re(this,"options");this.options={debug:a&&a.debug!==void 0?a.debug:!1,extractFII:a&&a.extractFII!==void 0?a.extractFII:!0,extractNonFII:a&&a.extractNonFII!==void 0?a.extractNonFII:!0}}extract(a){return new Promise((i,s)=>{const o=this.options.debug,c=new DataView(a.buffer);if(c.getUint16(0)!==65496){s(new Error("Not a valid jpeg"));return}const u=c.byteLength;let d=2,h=0,g;for(;d<u;){if(++h>250){s(new Error(`Found no marker after ${h} loops 😵`));return}if(c.getUint8(d)!==255){s(new Error(`Not a valid marker at offset 0x${d.toString(16)}, found: 0x${c.getUint8(d).toString(16)}`));return}if(g=c.getUint8(d+1),o&&console.log(`Marker: ${g.toString(16)}`),g===226){o&&console.log("Found APP2 marker (0xffe2)");const _=d+4;if(c.getUint32(_)===1297106432){const m=_+4;let E;if(c.getUint16(m)===18761)E=!1;else if(c.getUint16(m)===19789)E=!0;else{s(new Error("No valid endianness marker found in TIFF header"));return}if(c.getUint16(m+2,!E)!==42){s(new Error("Not valid TIFF data! (no 0x002A marker)"));return}const M=c.getUint32(m+4,!E);if(M<8){s(new Error("Not valid TIFF data! (First offset less than 8)"));return}const R=m+M,C=c.getUint16(R,!E),S=R+2;let v=0;for(let L=S;L<S+12*C;L+=12)c.getUint16(L,!E)===45057&&(v=c.getUint32(L+8,!E));const D=R+2+C*12+4,U=[];for(let L=D;L<D+v*16;L+=16){const N={MPType:c.getUint32(L,!E),size:c.getUint32(L+4,!E),dataOffset:c.getUint32(L+8,!E),dependantImages:c.getUint32(L+12,!E),start:-1,end:-1,isFII:!1};N.dataOffset?(N.start=m+N.dataOffset,N.isFII=!1):(N.start=0,N.isFII=!0),N.end=N.start+N.size,U.push(N)}if(this.options.extractNonFII&&U.length){const L=new Blob([c]),N=[];for(const z of U){if(z.isFII&&!this.options.extractFII)continue;const P=L.slice(z.start,z.end+1,"image/jpeg");N.push(P)}i(N)}}}d+=2+c.getUint16(d+2)}})}}const k2=async e=>{const a=X2(e);if(!a)throw new P_("Gain map XMP metadata not found");const s=await new W2({extractFII:!0,extractNonFII:!0}).extract(e);if(s.length!==2)throw new O_("Gain map recovery image not found");return{sdr:new Uint8Array(await s[0].arrayBuffer()),gainMap:new Uint8Array(await s[1].arrayBuffer()),metadata:a}},_v=e=>new Promise((a,i)=>{const s=document.createElement("img");s.onload=()=>{a(s)},s.onerror=o=>{i(o)},s.src=URL.createObjectURL(e)});class j2 extends Vg{constructor(i,s){super(s);Re(this,"_renderer");Re(this,"_renderTargetOptions");Re(this,"_internalLoadingManager");Re(this,"_config");this._config=i,i.renderer&&(this._renderer=i.renderer),this._internalLoadingManager=new Xg}setRenderer(i){return this._renderer=i,this}setRenderTargetOptions(i){return this._renderTargetOptions=i,this}prepareQuadRenderer(){this._renderer||console.warn("WARNING: A Renderer was not passed to this Loader constructor or in setRenderer, the result of this Loader will need to be converted to a Data Texture with toDataTexture() before you can use it in your renderer.");const i=this._config.createMaterial({gainMapMax:[1,1,1],gainMapMin:[0,0,0],gamma:[1,1,1],offsetHdr:[1,1,1],offsetSdr:[1,1,1],hdrCapacityMax:1,hdrCapacityMin:0,maxDisplayBoost:1,gainMap:new qi,sdr:new qi});return this._config.createQuadRenderer({width:16,height:16,type:Un,colorSpace:oa,material:i,renderer:this._renderer,renderTargetOptions:this._renderTargetOptions})}async processImages(i,s,o){const c=s?new Blob([s],{type:"image/jpeg"}):void 0,u=new Blob([i],{type:"image/jpeg"});let d,h,g=!1;if(typeof createImageBitmap>"u"){const _=await Promise.all([c?_v(c):Promise.resolve(void 0),_v(u)]);h=_[0],d=_[1],g=o==="flipY"}else{const _=await Promise.all([c?createImageBitmap(c,{imageOrientation:o||"flipY"}):Promise.resolve(void 0),createImageBitmap(u,{imageOrientation:o||"flipY"})]);h=_[0],d=_[1]}return{sdrImage:d,gainMapImage:h,needsFlip:g}}createTextures(i,s,o){const c=new qi(s||new ImageData(2,2),Ao,Yi,Yi,cn,ad,oi,Ln,1,oa);c.flipY=o,c.needsUpdate=!0;const u=new qi(i,Ao,Yi,Yi,cn,ad,oi,Ln,1,Cn);return u.flipY=o,u.needsUpdate=!0,{gainMap:c,sdr:u}}updateQuadRenderer(i,s,o,c,u){i.width=s.width,i.height=s.height,i.material.gainMap=o,i.material.sdr=c,i.material.gainMapMin=u.gainMapMin,i.material.gainMapMax=u.gainMapMax,i.material.offsetHdr=u.offsetHdr,i.material.offsetSdr=u.offsetSdr,i.material.gamma=u.gamma,i.material.hdrCapacityMin=u.hdrCapacityMin,i.material.hdrCapacityMax=u.hdrCapacityMax,i.material.maxDisplayBoost=Math.pow(2,u.hdrCapacityMax),i.material.needsUpdate=!0}}const Y2=`
varying vec2 vUv;

void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`,q2=`
// min half float value
#define HALF_FLOAT_MIN vec3( -65504, -65504, -65504 )
// max half float value
#define HALF_FLOAT_MAX vec3( 65504, 65504, 65504 )

uniform sampler2D sdr;
uniform sampler2D gainMap;
uniform vec3 gamma;
uniform vec3 offsetHdr;
uniform vec3 offsetSdr;
uniform vec3 gainMapMin;
uniform vec3 gainMapMax;
uniform float weightFactor;

varying vec2 vUv;

void main() {
  vec3 rgb = texture2D( sdr, vUv ).rgb;
  vec3 recovery = texture2D( gainMap, vUv ).rgb;
  vec3 logRecovery = pow( recovery, gamma );
  vec3 logBoost = gainMapMin * ( 1.0 - logRecovery ) + gainMapMax * logRecovery;
  vec3 hdrColor = (rgb + offsetSdr) * exp2( logBoost * weightFactor ) - offsetHdr;
  vec3 clampedHdrColor = max( HALF_FLOAT_MIN, min( HALF_FLOAT_MAX, hdrColor ));
  gl_FragColor = vec4( clampedHdrColor , 1.0 );
}
`;class Z2 extends On{constructor({gamma:i,offsetHdr:s,offsetSdr:o,gainMapMin:c,gainMapMax:u,maxDisplayBoost:d,hdrCapacityMin:h,hdrCapacityMax:g,sdr:_,gainMap:m}){super({name:"GainMapDecoderMaterial",vertexShader:Y2,fragmentShader:q2,uniforms:{sdr:{value:_},gainMap:{value:m},gamma:{value:new et(1/i[0],1/i[1],1/i[2])},offsetHdr:{value:new et().fromArray(s)},offsetSdr:{value:new et().fromArray(o)},gainMapMin:{value:new et().fromArray(c)},gainMapMax:{value:new et().fromArray(u)},weightFactor:{value:(Math.log2(d)-h)/(g-h)}},blending:Zn,depthTest:!1,depthWrite:!1});Re(this,"_maxDisplayBoost");Re(this,"_hdrCapacityMin");Re(this,"_hdrCapacityMax");this._maxDisplayBoost=d,this._hdrCapacityMin=h,this._hdrCapacityMax=g,this.needsUpdate=!0,this.uniformsNeedUpdate=!0}get sdr(){return this.uniforms.sdr.value}set sdr(i){this.uniforms.sdr.value=i}get gainMap(){return this.uniforms.gainMap.value}set gainMap(i){this.uniforms.gainMap.value=i}get offsetHdr(){return this.uniforms.offsetHdr.value.toArray()}set offsetHdr(i){this.uniforms.offsetHdr.value.fromArray(i)}get offsetSdr(){return this.uniforms.offsetSdr.value.toArray()}set offsetSdr(i){this.uniforms.offsetSdr.value.fromArray(i)}get gainMapMin(){return this.uniforms.gainMapMin.value.toArray()}set gainMapMin(i){this.uniforms.gainMapMin.value.fromArray(i)}get gainMapMax(){return this.uniforms.gainMapMax.value.toArray()}set gainMapMax(i){this.uniforms.gainMapMax.value.fromArray(i)}get gamma(){const i=this.uniforms.gamma.value;return[1/i.x,1/i.y,1/i.z]}set gamma(i){const s=this.uniforms.gamma.value;s.x=1/i[0],s.y=1/i[1],s.z=1/i[2]}get hdrCapacityMin(){return this._hdrCapacityMin}set hdrCapacityMin(i){this._hdrCapacityMin=i,this.calculateWeight()}get hdrCapacityMax(){return this._hdrCapacityMax}set hdrCapacityMax(i){this._hdrCapacityMax=i,this.calculateWeight()}get maxDisplayBoost(){return this._maxDisplayBoost}set maxDisplayBoost(i){this._maxDisplayBoost=Math.max(1,Math.min(65504,i)),this.calculateWeight()}calculateWeight(){const i=(Math.log2(this._maxDisplayBoost)-this._hdrCapacityMin)/(this._hdrCapacityMax-this._hdrCapacityMin);this.uniforms.weightFactor.value=Math.max(0,Math.min(1,i))}}class I_ extends j2{constructor(a,i){super({renderer:a,createMaterial:s=>new Z2(s),createQuadRenderer:s=>new th(s)},i)}async render(a,i,s,o){const{sdrImage:c,gainMapImage:u,needsFlip:d}=await this.processImages(s,o,"flipY"),{gainMap:h,sdr:g}=this.createTextures(c,u,d);this.updateQuadRenderer(a,c,h,g,i),a.render()}}class K2 extends I_{load([a,i,s],o,c,u){const d=this.prepareQuadRenderer();let h,g,_;const m=async()=>{if(h&&g&&_){try{await this.render(d,_,h,g)}catch(x){this.manager.itemError(a),this.manager.itemError(i),this.manager.itemError(s),typeof u=="function"&&u(x),d.disposeOnDemandRenderer();return}typeof o=="function"&&o(d),this.manager.itemEnd(a),this.manager.itemEnd(i),this.manager.itemEnd(s),d.disposeOnDemandRenderer()}};let E=!0,M=0,R=0,C=!0,S=0,v=0,T=!0,D=0,U=0;const L=()=>{if(typeof c=="function"){const x=M+S+D,y=R+v+U,B=E&&C&&T;c(new ProgressEvent("progress",{lengthComputable:B,loaded:y,total:x}))}};this.manager.itemStart(a),this.manager.itemStart(i),this.manager.itemStart(s);const N=new _o(this._internalLoadingManager);N.setResponseType("arraybuffer"),N.setRequestHeader(this.requestHeader),N.setPath(this.path),N.setWithCredentials(this.withCredentials),N.load(a,async x=>{if(typeof x=="string")throw new Error("Invalid sdr buffer");h=x,await m()},x=>{E=x.lengthComputable,R=x.loaded,M=x.total,L()},x=>{this.manager.itemError(a),typeof u=="function"&&u(x)});const z=new _o(this._internalLoadingManager);z.setResponseType("arraybuffer"),z.setRequestHeader(this.requestHeader),z.setPath(this.path),z.setWithCredentials(this.withCredentials),z.load(i,async x=>{if(typeof x=="string")throw new Error("Invalid gainmap buffer");g=x,await m()},x=>{C=x.lengthComputable,v=x.loaded,S=x.total,L()},x=>{this.manager.itemError(i),typeof u=="function"&&u(x)});const P=new _o(this._internalLoadingManager);return P.setRequestHeader(this.requestHeader),P.setPath(this.path),P.setWithCredentials(this.withCredentials),P.load(s,async x=>{if(typeof x!="string")throw new Error("Invalid metadata string");_=JSON.parse(x),await m()},x=>{T=x.lengthComputable,U=x.loaded,D=x.total,L()},x=>{this.manager.itemError(s),typeof u=="function"&&u(x)}),d}}class Q2 extends I_{load(a,i,s,o){const c=this.prepareQuadRenderer(),u=new _o(this._internalLoadingManager);return u.setResponseType("arraybuffer"),u.setRequestHeader(this.requestHeader),u.setPath(this.path),u.setWithCredentials(this.withCredentials),this.manager.itemStart(a),u.load(a,async d=>{if(typeof d=="string")throw new Error("Invalid buffer, received [string], was expecting [ArrayBuffer]");const h=new Uint8Array(d);let g,_,m;try{const E=await k2(h);g=E.sdr,_=E.gainMap,m=E.metadata}catch(E){if(E instanceof P_||E instanceof O_)console.warn(`Failure to reconstruct an HDR image from ${a}: Gain map metadata not found in the file, HDRJPGLoader will render the SDR jpeg`),m={gainMapMin:[0,0,0],gainMapMax:[1,1,1],gamma:[1,1,1],hdrCapacityMin:0,hdrCapacityMax:1,offsetHdr:[0,0,0],offsetSdr:[0,0,0]},g=h;else throw E}try{await this.render(c,m,g.buffer,_==null?void 0:_.buffer)}catch(E){this.manager.itemError(a),typeof o=="function"&&o(E),c.disposeOnDemandRenderer();return}typeof i=="function"&&i(c),this.manager.itemEnd(a),c.disposeOnDemandRenderer()},s,d=>{this.manager.itemError(a),typeof o=="function"&&o(d)}),c}}const Do={apartment:"lebombo_1k.hdr",city:"potsdamer_platz_1k.hdr",dawn:"kiara_1_dawn_1k.hdr",forest:"forest_slope_1k.hdr",lobby:"st_fagans_interior_1k.hdr",night:"dikhololo_night_1k.hdr",park:"rooitou_park_1k.hdr",studio:"studio_small_03_1k.hdr",sunset:"venice_sunset_1k.hdr",warehouse:"empty_warehouse_01_1k.hdr"},B_="https://raw.githack.com/pmndrs/drei-assets/456060a26bbeb8fdf79326f224b6d99b8bcce736/hdri/",ys=e=>Array.isArray(e),nh=["/px.png","/nx.png","/py.png","/ny.png","/pz.png","/nz.png"];function vc({files:e=nh,path:a="",preset:i=void 0,colorSpace:s=void 0,extensions:o}={}){i&&(ih(i),e=Do[i],a=B_);const c=ys(e),{extension:u,isCubemap:d}=ah(e),h=rh(u);if(!h)throw new Error("useEnvironment: Unrecognized file extension: "+e);const g=tn(M=>M.gl);X.useLayoutEffect(()=>{if(u!=="webp"&&u!=="jpg"&&u!=="jpeg")return;function M(){Na.clear(h,c?[e]:e)}g.domElement.addEventListener("webglcontextlost",M,{once:!0})},[e,g.domElement]);const _=Na(h,c?[e]:e,M=>{(u==="webp"||u==="jpg"||u==="jpeg")&&M.setRenderer(g),M.setPath==null||M.setPath(a),o&&o(M)});let m=c?_[0]:_;if(u==="jpg"||u==="jpeg"||u==="webp"){var E;m=(E=m.renderTarget)==null?void 0:E.texture}return m.mapping=d?Br:bo,m.colorSpace=s??(d?"srgb":"srgb-linear"),m}const J2={files:nh,path:"",preset:void 0,extensions:void 0};vc.preload=e=>{const a={...J2,...e};let{files:i,path:s=""}=a;const{preset:o,extensions:c}=a;o&&(ih(o),i=Do[o],s=B_);const{extension:u}=ah(i);if(u==="webp"||u==="jpg"||u==="jpeg")throw new Error("useEnvironment: Preloading gainmaps is not supported");const d=rh(u);if(!d)throw new Error("useEnvironment: Unrecognized file extension: "+i);Na.preload(d,ys(i)?[i]:i,h=>{h.setPath==null||h.setPath(s),c&&c(h)})};const $2={files:nh,preset:void 0};vc.clear=e=>{const a={...$2,...e};let{files:i}=a;const{preset:s}=a;s&&(ih(s),i=Do[s]);const{extension:o}=ah(i),c=rh(o);if(!c)throw new Error("useEnvironment: Unrecognized file extension: "+i);Na.clear(c,ys(i)?[i]:i)};function ih(e){if(!(e in Do))throw new Error("Preset must be one of: "+Object.keys(Do).join(", "))}function ah(e){var a;const i=ys(e)&&e.length===6,s=ys(e)&&e.length===3&&e.some(u=>u.endsWith("json")),o=ys(e)?e[0]:e;return{extension:i?"cube":s?"webp":o.startsWith("data:application/exr")?"exr":o.startsWith("data:application/hdr")?"hdr":o.startsWith("data:image/jpeg")?"jpg":(a=o.split(".").pop())==null||(a=a.split("?"))==null||(a=a.shift())==null?void 0:a.toLowerCase(),isCubemap:i,isGainmap:s}}function rh(e){return e==="cube"?zg:e==="hdr"?L2:e==="exr"?O2:e==="jpg"||e==="jpeg"?Q2:e==="webp"?K2:null}const e3=e=>e.current&&e.current.isScene,t3=e=>e3(e)?e.current:e;function sh(e,a,i,s,o={}){var c,u,d,h;o={backgroundBlurriness:0,backgroundIntensity:1,backgroundRotation:[0,0,0],environmentIntensity:1,environmentRotation:[0,0,0],...o};const g=t3(a||i),_=g.background,m=g.environment,E={backgroundBlurriness:g.backgroundBlurriness,backgroundIntensity:g.backgroundIntensity,backgroundRotation:(c=(u=g.backgroundRotation)==null||u.clone==null?void 0:u.clone())!==null&&c!==void 0?c:[0,0,0],environmentIntensity:g.environmentIntensity,environmentRotation:(d=(h=g.environmentRotation)==null||h.clone==null?void 0:h.clone())!==null&&d!==void 0?d:[0,0,0]};return e!=="only"&&(g.environment=s),e&&(g.background=s),ma(g,o),()=>{e!=="only"&&(g.environment=m),e&&(g.background=_),ma(g,E)}}function oh({scene:e,background:a=!1,map:i,...s}){const o=tn(c=>c.scene);return X.useLayoutEffect(()=>{if(i)return sh(a,e,o,i,s)}),null}function F_({background:e=!1,scene:a,blur:i,backgroundBlurriness:s,backgroundIntensity:o,backgroundRotation:c,environmentIntensity:u,environmentRotation:d,...h}){const g=vc(h),_=tn(m=>m.scene);return X.useLayoutEffect(()=>sh(e,a,_,g,{backgroundBlurriness:i??s,backgroundIntensity:o,backgroundRotation:c,environmentIntensity:u,environmentRotation:d})),X.useEffect(()=>()=>{g.dispose()},[g]),null}function n3({children:e,near:a=.1,far:i=1e3,resolution:s=256,frames:o=1,map:c,background:u=!1,blur:d,backgroundBlurriness:h,backgroundIntensity:g,backgroundRotation:_,environmentIntensity:m,environmentRotation:E,scene:M,files:R,path:C,preset:S=void 0,extensions:v}){const T=tn(P=>P.gl),D=tn(P=>P.scene),U=X.useRef(null),[L]=X.useState(()=>new As),N=X.useMemo(()=>{const P=new rc(s);return P.texture.type=Un,P},[s]);X.useEffect(()=>()=>{N.dispose()},[N]),X.useLayoutEffect(()=>{if(o===1){const P=T.autoClear;T.autoClear=!0,U.current.update(T,L),T.autoClear=P}return sh(u,M,D,N.texture,{backgroundBlurriness:d??h,backgroundIntensity:g,backgroundRotation:_,environmentIntensity:m,environmentRotation:E})},[e,L,N.texture,M,D,u,o,T]);let z=1;return Pn(()=>{if(o===1/0||z<o){const P=T.autoClear;T.autoClear=!0,U.current.update(T,L),T.autoClear=P,z++}}),X.createElement(X.Fragment,null,KC(X.createElement(X.Fragment,null,e,X.createElement("cubeCamera",{ref:U,args:[a,i,N]}),R||S?X.createElement(F_,{background:!0,files:R,preset:S,path:C,extensions:v}):c?X.createElement(oh,{background:!0,map:c,extensions:v}):null),L))}function i3(e){var a,i,s,o;const c=vc(e),u=e.map||c;X.useMemo(()=>Io({GroundProjectedEnvImpl:N2}),[]),X.useEffect(()=>()=>{c.dispose()},[c]);const d=X.useMemo(()=>[u],[u]),h=(a=e.ground)==null?void 0:a.height,g=(i=e.ground)==null?void 0:i.radius,_=(s=(o=e.ground)==null?void 0:o.scale)!==null&&s!==void 0?s:1e3;return X.createElement(X.Fragment,null,X.createElement(oh,Cs({},e,{map:u})),X.createElement("groundProjectedEnvImpl",{args:d,scale:_,height:h,radius:g}))}function a3(e){return e.ground?X.createElement(i3,e):e.map?X.createElement(oh,e):e.children?X.createElement(n3,e):X.createElement(F_,e)}/**
 * postprocessing v6.38.2 build Mon Dec 22 2025
 * https://github.com/pmndrs/postprocessing
 * Copyright 2015-2025 Raoul van Rüschen
 * @license Zlib
 */var mf=1/1e3,r3=1e3,s3=class{constructor(){this.startTime=performance.now(),this.previousTime=0,this.currentTime=0,this._delta=0,this._elapsed=0,this._fixedDelta=1e3/60,this.timescale=1,this.useFixedDelta=!1,this._autoReset=!1}get autoReset(){return this._autoReset}set autoReset(e){typeof document<"u"&&document.hidden!==void 0&&(e?document.addEventListener("visibilitychange",this):document.removeEventListener("visibilitychange",this),this._autoReset=e)}get delta(){return this._delta*mf}get fixedDelta(){return this._fixedDelta*mf}set fixedDelta(e){this._fixedDelta=e*r3}get elapsed(){return this._elapsed*mf}update(e){this.useFixedDelta?this._delta=this.fixedDelta:(this.previousTime=this.currentTime,this.currentTime=(e!==void 0?e:performance.now())-this.startTime,this._delta=this.currentTime-this.previousTime),this._delta*=this.timescale,this._elapsed+=this._delta}reset(){this._delta=0,this._elapsed=0,this.currentTime=performance.now()-this.startTime}getDelta(){return this.delta}getElapsed(){return this.elapsed}handleEvent(e){document.hidden||(this.currentTime=performance.now()-this.startTime)}dispose(){this.autoReset=!1}},o3=(()=>{const e=new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),a=new Float32Array([0,0,2,0,0,2]),i=new zr;return i.setAttribute("position",new wa(e,3)),i.setAttribute("uv",new wa(a,2)),i})(),pi=class gd{static get fullscreenGeometry(){return o3}constructor(a="Pass",i=new As,s=new ar){this.name=a,this.renderer=null,this.scene=i,this.camera=s,this.screen=null,this.rtt=!0,this.needsSwap=!0,this.needsDepthTexture=!1,this.enabled=!0}get renderToScreen(){return!this.rtt}set renderToScreen(a){if(this.rtt===a){const i=this.fullscreenMaterial;i!==null&&(i.needsUpdate=!0),this.rtt=!a}}set mainScene(a){}set mainCamera(a){}setRenderer(a){this.renderer=a}isEnabled(){return this.enabled}setEnabled(a){this.enabled=a}get fullscreenMaterial(){return this.screen!==null?this.screen.material:null}set fullscreenMaterial(a){let i=this.screen;i!==null?i.material=a:(i=new Oi(gd.fullscreenGeometry,a),i.frustumCulled=!1,this.scene===null&&(this.scene=new As),this.scene.add(i),this.screen=i)}getFullscreenMaterial(){return this.fullscreenMaterial}setFullscreenMaterial(a){this.fullscreenMaterial=a}getDepthTexture(){return null}setDepthTexture(a,i=Gr){}render(a,i,s,o,c){throw new Error("Render method not implemented!")}setSize(a,i){}initialize(a,i,s){}dispose(){for(const a of Object.keys(this)){const i=this[a];(i instanceof xn||i instanceof kd||i instanceof qi||i instanceof gd)&&this[a].dispose()}this.fullscreenMaterial!==null&&this.fullscreenMaterial.dispose()}},l3=class extends pi{constructor(){super("ClearMaskPass",null,null),this.needsSwap=!1}render(e,a,i,s,o){const c=e.state.buffers.stencil;c.setLocked(!1),c.setTest(!1)}},c3=`#ifdef COLOR_WRITE
#include <common>
#include <dithering_pars_fragment>
#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
#endif
#ifdef DEPTH_WRITE
#include <packing>
#ifdef GL_FRAGMENT_PRECISION_HIGH
uniform highp sampler2D depthBuffer;
#else
uniform mediump sampler2D depthBuffer;
#endif
float readDepth(const in vec2 uv){
#if DEPTH_PACKING == 3201
return unpackRGBAToDepth(texture2D(depthBuffer,uv));
#else
return texture2D(depthBuffer,uv).r;
#endif
}
#endif
#ifdef USE_WEIGHTS
uniform vec4 channelWeights;
#endif
uniform float opacity;varying vec2 vUv;void main(){
#ifdef COLOR_WRITE
vec4 texel=texture2D(inputBuffer,vUv);
#ifdef USE_WEIGHTS
texel*=channelWeights;
#endif
gl_FragColor=opacity*texel;
#ifdef COLOR_SPACE_CONVERSION
#include <colorspace_fragment>
#endif
#include <dithering_fragment>
#else
gl_FragColor=vec4(0.0);
#endif
#ifdef DEPTH_WRITE
gl_FragDepth=readDepth(vUv);
#endif
}`,lh="varying vec2 vUv;void main(){vUv=position.xy*0.5+0.5;gl_Position=vec4(position.xy,1.0,1.0);}",H_=class extends On{constructor(){super({name:"CopyMaterial",defines:{COLOR_SPACE_CONVERSION:"1",DEPTH_PACKING:"0",COLOR_WRITE:"1"},uniforms:{inputBuffer:new At(null),depthBuffer:new At(null),channelWeights:new At(null),opacity:new At(1)},blending:Zn,toneMapped:!1,depthWrite:!1,depthTest:!1,fragmentShader:c3,vertexShader:lh}),this.depthFunc=yo}get inputBuffer(){return this.uniforms.inputBuffer.value}set inputBuffer(e){const a=e!==null;this.colorWrite!==a&&(a?this.defines.COLOR_WRITE=!0:delete this.defines.COLOR_WRITE,this.colorWrite=a,this.needsUpdate=!0),this.uniforms.inputBuffer.value=e}get depthBuffer(){return this.uniforms.depthBuffer.value}set depthBuffer(e){const a=e!==null;this.depthWrite!==a&&(a?this.defines.DEPTH_WRITE=!0:delete this.defines.DEPTH_WRITE,this.depthTest=a,this.depthWrite=a,this.needsUpdate=!0),this.uniforms.depthBuffer.value=e}set depthPacking(e){this.defines.DEPTH_PACKING=e.toFixed(0),this.needsUpdate=!0}get colorSpaceConversion(){return this.defines.COLOR_SPACE_CONVERSION!==void 0}set colorSpaceConversion(e){this.colorSpaceConversion!==e&&(e?this.defines.COLOR_SPACE_CONVERSION=!0:delete this.defines.COLOR_SPACE_CONVERSION,this.needsUpdate=!0)}get channelWeights(){return this.uniforms.channelWeights.value}set channelWeights(e){e!==null?(this.defines.USE_WEIGHTS="1",this.uniforms.channelWeights.value=e):delete this.defines.USE_WEIGHTS,this.needsUpdate=!0}setInputBuffer(e){this.uniforms.inputBuffer.value=e}getOpacity(e){return this.uniforms.opacity.value}setOpacity(e){this.uniforms.opacity.value=e}},z_=class extends pi{constructor(e,a=!0){super("CopyPass"),this.fullscreenMaterial=new H_,this.needsSwap=!1,this.renderTarget=e,e===void 0&&(this.renderTarget=new xn(1,1,{minFilter:cn,magFilter:cn,stencilBuffer:!1,depthBuffer:!1}),this.renderTarget.texture.name="CopyPass.Target"),this.autoResize=a}get resize(){return this.autoResize}set resize(e){this.autoResize=e}get texture(){return this.renderTarget.texture}getTexture(){return this.renderTarget.texture}setAutoResizeEnabled(e){this.autoResize=e}render(e,a,i,s,o){this.fullscreenMaterial.inputBuffer=a.texture,e.setRenderTarget(this.renderToScreen?null:this.renderTarget),e.render(this.scene,this.camera)}setSize(e,a){this.autoResize&&this.renderTarget.setSize(e,a)}initialize(e,a,i){i!==void 0&&(this.renderTarget.texture.type=i,i!==Ln?this.fullscreenMaterial.defines.FRAMEBUFFER_PRECISION_HIGH="1":e!==null&&e.outputColorSpace===Cn&&(this.renderTarget.texture.colorSpace=Cn))}},Ev=new xt,G_=class extends pi{constructor(e=!0,a=!0,i=!1){super("ClearPass",null,null),this.needsSwap=!1,this.color=e,this.depth=a,this.stencil=i,this.overrideClearColor=null,this.overrideClearAlpha=-1}setClearFlags(e,a,i){this.color=e,this.depth=a,this.stencil=i}getOverrideClearColor(){return this.overrideClearColor}setOverrideClearColor(e){this.overrideClearColor=e}getOverrideClearAlpha(){return this.overrideClearAlpha}setOverrideClearAlpha(e){this.overrideClearAlpha=e}render(e,a,i,s,o){const c=this.overrideClearColor,u=this.overrideClearAlpha,d=e.getClearAlpha(),h=c!==null,g=u>=0;h?(e.getClearColor(Ev),e.setClearColor(c,g?u:d)):g&&e.setClearAlpha(u),e.setRenderTarget(this.renderToScreen?null:a),e.clear(this.color,this.depth,this.stencil),h?e.setClearColor(Ev,d):g&&e.setClearAlpha(d)}},u3=class extends pi{constructor(e,a){super("MaskPass",e,a),this.needsSwap=!1,this.clearPass=new G_(!1,!1,!0),this.inverse=!1}set mainScene(e){this.scene=e}set mainCamera(e){this.camera=e}get inverted(){return this.inverse}set inverted(e){this.inverse=e}get clear(){return this.clearPass.enabled}set clear(e){this.clearPass.enabled=e}getClearPass(){return this.clearPass}isInverted(){return this.inverted}setInverted(e){this.inverted=e}render(e,a,i,s,o){const c=e.getContext(),u=e.state.buffers,d=this.scene,h=this.camera,g=this.clearPass,_=this.inverted?0:1,m=1-_;u.color.setMask(!1),u.depth.setMask(!1),u.color.setLocked(!0),u.depth.setLocked(!0),u.stencil.setTest(!0),u.stencil.setOp(c.REPLACE,c.REPLACE,c.REPLACE),u.stencil.setFunc(c.ALWAYS,_,4294967295),u.stencil.setClear(m),u.stencil.setLocked(!0),this.clearPass.enabled&&(this.renderToScreen?g.render(e,null):(g.render(e,a),g.render(e,i))),this.renderToScreen?(e.setRenderTarget(null),e.render(d,h)):(e.setRenderTarget(a),e.render(d,h),e.setRenderTarget(i),e.render(d,h)),u.color.setLocked(!1),u.depth.setLocked(!1),u.stencil.setLocked(!1),u.stencil.setFunc(c.EQUAL,1,4294967295),u.stencil.setOp(c.KEEP,c.KEEP,c.KEEP),u.stencil.setLocked(!0)}},f3=class{constructor(e=null,{depthBuffer:a=!0,stencilBuffer:i=!1,multisampling:s=0,frameBufferType:o}={}){this.renderer=null,this.inputBuffer=this.createBuffer(a,i,o,s),this.outputBuffer=this.inputBuffer.clone(),this.copyPass=new z_,this.depthTexture=null,this.passes=[],this.timer=new s3,this.autoRenderToScreen=!0,this.setRenderer(e)}get multisampling(){return this.inputBuffer.samples||0}set multisampling(e){const a=this.inputBuffer,i=this.multisampling;i>0&&e>0?(this.inputBuffer.samples=e,this.outputBuffer.samples=e,this.inputBuffer.dispose(),this.outputBuffer.dispose()):i!==e&&(this.inputBuffer.dispose(),this.outputBuffer.dispose(),this.inputBuffer=this.createBuffer(a.depthBuffer,a.stencilBuffer,a.texture.type,e),this.inputBuffer.depthTexture=this.depthTexture,this.outputBuffer=this.inputBuffer.clone())}getTimer(){return this.timer}getRenderer(){return this.renderer}setRenderer(e){if(this.renderer=e,e!==null){const a=e.getSize(new Xt),i=e.getContext().getContextAttributes().alpha,s=this.inputBuffer.texture.type;s===Ln&&e.outputColorSpace===Cn&&(this.inputBuffer.texture.colorSpace=Cn,this.outputBuffer.texture.colorSpace=Cn,this.inputBuffer.dispose(),this.outputBuffer.dispose()),e.autoClear=!1,this.setSize(a.width,a.height);for(const o of this.passes)o.initialize(e,i,s)}}replaceRenderer(e,a=!0){const i=this.renderer,s=i.domElement.parentNode;return this.setRenderer(e),a&&s!==null&&(s.removeChild(i.domElement),s.appendChild(e.domElement)),i}createDepthTexture(){const e=this.depthTexture=new Ir;return this.inputBuffer.depthTexture=e,this.inputBuffer.dispose(),this.inputBuffer.stencilBuffer?(e.format=er,e.type=Pr):e.type=ga,e}deleteDepthTexture(){if(this.depthTexture!==null){this.depthTexture.dispose(),this.depthTexture=null,this.inputBuffer.depthTexture=null,this.inputBuffer.dispose();for(const e of this.passes)e.setDepthTexture(null)}}createBuffer(e,a,i,s){const o=this.renderer,c=o===null?new Xt:o.getDrawingBufferSize(new Xt),u={minFilter:cn,magFilter:cn,stencilBuffer:a,depthBuffer:e,type:i},d=new xn(c.width,c.height,u);return s>0&&(d.samples=s),i===Ln&&o!==null&&o.outputColorSpace===Cn&&(d.texture.colorSpace=Cn),d.texture.name="EffectComposer.Buffer",d.texture.generateMipmaps=!1,d}setMainScene(e){for(const a of this.passes)a.mainScene=e}setMainCamera(e){for(const a of this.passes)a.mainCamera=e}addPass(e,a){const i=this.passes,s=this.renderer,o=s.getDrawingBufferSize(new Xt),c=s.getContext().getContextAttributes().alpha,u=this.inputBuffer.texture.type;if(e.setRenderer(s),e.setSize(o.width,o.height),e.initialize(s,c,u),this.autoRenderToScreen&&(i.length>0&&(i[i.length-1].renderToScreen=!1),e.renderToScreen&&(this.autoRenderToScreen=!1)),a!==void 0?i.splice(a,0,e):i.push(e),this.autoRenderToScreen&&(i[i.length-1].renderToScreen=!0),e.needsDepthTexture||this.depthTexture!==null)if(this.depthTexture===null){const d=this.createDepthTexture();for(e of i)e.setDepthTexture(d)}else e.setDepthTexture(this.depthTexture)}removePass(e){const a=this.passes,i=a.indexOf(e);if(i!==-1&&a.splice(i,1).length>0){if(this.depthTexture!==null){const c=(d,h)=>d||h.needsDepthTexture;a.reduce(c,!1)||(e.getDepthTexture()===this.depthTexture&&e.setDepthTexture(null),this.deleteDepthTexture())}this.autoRenderToScreen&&i===a.length&&(e.renderToScreen=!1,a.length>0&&(a[a.length-1].renderToScreen=!0))}}removeAllPasses(){const e=this.passes;this.deleteDepthTexture(),e.length>0&&(this.autoRenderToScreen&&(e[e.length-1].renderToScreen=!1),this.passes=[])}render(e){const a=this.renderer,i=this.copyPass;let s=this.inputBuffer,o=this.outputBuffer,c=!1,u,d,h;e===void 0&&(this.timer.update(),e=this.timer.getDelta());for(const g of this.passes)g.enabled&&(g.render(a,s,o,e,c),g.needsSwap&&(c&&(i.renderToScreen=g.renderToScreen,u=a.getContext(),d=a.state.buffers.stencil,d.setFunc(u.NOTEQUAL,1,4294967295),i.render(a,s,o,e,c),d.setFunc(u.EQUAL,1,4294967295)),h=s,s=o,o=h),g instanceof u3?c=!0:g instanceof l3&&(c=!1))}setSize(e,a,i){const s=this.renderer,o=s.getSize(new Xt);(e===void 0||a===void 0)&&(e=o.width,a=o.height),(o.width!==e||o.height!==a)&&s.setSize(e,a,i);const c=s.getDrawingBufferSize(new Xt);this.inputBuffer.setSize(c.width,c.height),this.outputBuffer.setSize(c.width,c.height);for(const u of this.passes)u.setSize(c.width,c.height)}reset(){this.dispose(),this.autoRenderToScreen=!0}dispose(){for(const e of this.passes)e.dispose();this.passes=[],this.inputBuffer!==null&&this.inputBuffer.dispose(),this.outputBuffer!==null&&this.outputBuffer.dispose(),this.deleteDepthTexture(),this.copyPass.dispose(),this.timer.dispose(),pi.fullscreenGeometry.dispose()}},Nr={NONE:0,DEPTH:1,CONVOLUTION:2},Jt={FRAGMENT_HEAD:"FRAGMENT_HEAD",FRAGMENT_MAIN_UV:"FRAGMENT_MAIN_UV",FRAGMENT_MAIN_IMAGE:"FRAGMENT_MAIN_IMAGE",VERTEX_HEAD:"VERTEX_HEAD",VERTEX_MAIN_SUPPORT:"VERTEX_MAIN_SUPPORT"},d3=class{constructor(){this.shaderParts=new Map([[Jt.FRAGMENT_HEAD,null],[Jt.FRAGMENT_MAIN_UV,null],[Jt.FRAGMENT_MAIN_IMAGE,null],[Jt.VERTEX_HEAD,null],[Jt.VERTEX_MAIN_SUPPORT,null]]),this.defines=new Map,this.uniforms=new Map,this.blendModes=new Map,this.extensions=new Set,this.attributes=Nr.NONE,this.varyings=new Set,this.uvTransformation=!1,this.readDepth=!1,this.colorSpace=oa}},vf=!1,Sv=class{constructor(e=null){this.originalMaterials=new Map,this.material=null,this.materials=null,this.materialsBackSide=null,this.materialsDoubleSide=null,this.materialsFlatShaded=null,this.materialsFlatShadedBackSide=null,this.materialsFlatShadedDoubleSide=null,this.setMaterial(e),this.meshCount=0,this.replaceMaterial=a=>{if(a.isMesh){let i;if(a.material.flatShading)switch(a.material.side){case ei:i=this.materialsFlatShadedDoubleSide;break;case ti:i=this.materialsFlatShadedBackSide;break;default:i=this.materialsFlatShaded;break}else switch(a.material.side){case ei:i=this.materialsDoubleSide;break;case ti:i=this.materialsBackSide;break;default:i=this.materials;break}this.originalMaterials.set(a,a.material),a.isSkinnedMesh?a.material=i[2]:a.isInstancedMesh?a.material=i[1]:a.material=i[0],++this.meshCount}}}cloneMaterial(e){if(!(e instanceof On))return e.clone();const a=e.uniforms,i=new Map;for(const o in a){const c=a[o].value;c.isRenderTargetTexture&&(a[o].value=null,i.set(o,c))}const s=e.clone();for(const o of i)a[o[0]].value=o[1],s.uniforms[o[0]].value=o[1];return s}setMaterial(e){if(this.disposeMaterials(),this.material=e,e!==null){const a=this.materials=[this.cloneMaterial(e),this.cloneMaterial(e),this.cloneMaterial(e)];for(const i of a)i.uniforms=Object.assign({},e.uniforms),i.side=Lr;a[2].skinning=!0,this.materialsBackSide=a.map(i=>{const s=this.cloneMaterial(i);return s.uniforms=Object.assign({},e.uniforms),s.side=ti,s}),this.materialsDoubleSide=a.map(i=>{const s=this.cloneMaterial(i);return s.uniforms=Object.assign({},e.uniforms),s.side=ei,s}),this.materialsFlatShaded=a.map(i=>{const s=this.cloneMaterial(i);return s.uniforms=Object.assign({},e.uniforms),s.flatShading=!0,s}),this.materialsFlatShadedBackSide=a.map(i=>{const s=this.cloneMaterial(i);return s.uniforms=Object.assign({},e.uniforms),s.flatShading=!0,s.side=ti,s}),this.materialsFlatShadedDoubleSide=a.map(i=>{const s=this.cloneMaterial(i);return s.uniforms=Object.assign({},e.uniforms),s.flatShading=!0,s.side=ei,s})}}render(e,a,i){const s=e.shadowMap.enabled;if(e.shadowMap.enabled=!1,vf){const o=this.originalMaterials;this.meshCount=0,a.traverse(this.replaceMaterial),e.render(a,i);for(const c of o)c[0].material=c[1];this.meshCount!==o.size&&o.clear()}else{const o=a.overrideMaterial;a.overrideMaterial=this.material,e.render(a,i),a.overrideMaterial=o}e.shadowMap.enabled=s}disposeMaterials(){if(this.material!==null){const e=this.materials.concat(this.materialsBackSide).concat(this.materialsDoubleSide).concat(this.materialsFlatShaded).concat(this.materialsFlatShadedBackSide).concat(this.materialsFlatShadedDoubleSide);for(const a of e)a.dispose()}}dispose(){this.originalMaterials.clear(),this.disposeMaterials()}static get workaroundEnabled(){return vf}static set workaroundEnabled(e){vf=e}},Qa=-1,li=class extends Lo{constructor(e,a=Qa,i=Qa,s=1){super(),this.resizable=e,this.baseSize=new Xt(1,1),this.preferredSize=new Xt(a,i),this.target=this.preferredSize,this.s=s,this.effectiveSize=new Xt,this.addEventListener("change",()=>this.updateEffectiveSize()),this.updateEffectiveSize()}updateEffectiveSize(){const e=this.baseSize,a=this.preferredSize,i=this.effectiveSize,s=this.scale;a.width!==Qa?i.width=a.width:a.height!==Qa?i.width=Math.round(a.height*(e.width/Math.max(e.height,1))):i.width=Math.round(e.width*s),a.height!==Qa?i.height=a.height:a.width!==Qa?i.height=Math.round(a.width/Math.max(e.width/Math.max(e.height,1),1)):i.height=Math.round(e.height*s)}get width(){return this.effectiveSize.width}set width(e){this.preferredWidth=e}get height(){return this.effectiveSize.height}set height(e){this.preferredHeight=e}getWidth(){return this.width}getHeight(){return this.height}get scale(){return this.s}set scale(e){this.s!==e&&(this.s=e,this.preferredSize.setScalar(Qa),this.dispatchEvent({type:"change"}),this.resizable.setSize(this.baseSize.width,this.baseSize.height))}getScale(){return this.scale}setScale(e){this.scale=e}get baseWidth(){return this.baseSize.width}set baseWidth(e){this.baseSize.width!==e&&(this.baseSize.width=e,this.dispatchEvent({type:"change"}),this.resizable.setSize(this.baseSize.width,this.baseSize.height))}getBaseWidth(){return this.baseWidth}setBaseWidth(e){this.baseWidth=e}get baseHeight(){return this.baseSize.height}set baseHeight(e){this.baseSize.height!==e&&(this.baseSize.height=e,this.dispatchEvent({type:"change"}),this.resizable.setSize(this.baseSize.width,this.baseSize.height))}getBaseHeight(){return this.baseHeight}setBaseHeight(e){this.baseHeight=e}setBaseSize(e,a){(this.baseSize.width!==e||this.baseSize.height!==a)&&(this.baseSize.set(e,a),this.dispatchEvent({type:"change"}),this.resizable.setSize(this.baseSize.width,this.baseSize.height))}get preferredWidth(){return this.preferredSize.width}set preferredWidth(e){this.preferredSize.width!==e&&(this.preferredSize.width=e,this.dispatchEvent({type:"change"}),this.resizable.setSize(this.baseSize.width,this.baseSize.height))}getPreferredWidth(){return this.preferredWidth}setPreferredWidth(e){this.preferredWidth=e}get preferredHeight(){return this.preferredSize.height}set preferredHeight(e){this.preferredSize.height!==e&&(this.preferredSize.height=e,this.dispatchEvent({type:"change"}),this.resizable.setSize(this.baseSize.width,this.baseSize.height))}getPreferredHeight(){return this.preferredHeight}setPreferredHeight(e){this.preferredHeight=e}setPreferredSize(e,a){(this.preferredSize.width!==e||this.preferredSize.height!==a)&&(this.preferredSize.set(e,a),this.dispatchEvent({type:"change"}),this.resizable.setSize(this.baseSize.width,this.baseSize.height))}copy(e){this.s=e.scale,this.baseSize.set(e.baseWidth,e.baseHeight),this.preferredSize.set(e.preferredWidth,e.preferredHeight),this.dispatchEvent({type:"change"}),this.resizable.setSize(this.baseSize.width,this.baseSize.height)}static get AUTO_SIZE(){return Qa}},Gt={ADD:0,ALPHA:1,AVERAGE:2,COLOR:3,COLOR_BURN:4,COLOR_DODGE:5,DARKEN:6,DIFFERENCE:7,DIVIDE:8,DST:9,EXCLUSION:10,HARD_LIGHT:11,HARD_MIX:12,HUE:13,INVERT:14,INVERT_RGB:15,LIGHTEN:16,LINEAR_BURN:17,LINEAR_DODGE:18,LINEAR_LIGHT:19,LUMINOSITY:20,MULTIPLY:21,NEGATION:22,NORMAL:23,OVERLAY:24,PIN_LIGHT:25,REFLECT:26,SATURATION:27,SCREEN:28,SOFT_LIGHT:29,SRC:30,SUBTRACT:31,VIVID_LIGHT:32},h3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb+src.rgb;return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",p3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){return mix(dst,src,src.a*opacity);}",m3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=(dst.rgb+src.rgb)*0.5;return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",v3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=RGBToHSL(dst.rgb);vec3 b=RGBToHSL(src.rgb);vec3 c=HSLToRGB(vec3(b.xy,a.z));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",g3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=dst.rgb,b=src.rgb;vec3 c=mix(step(0.0,b)*(1.0-min(vec3(1.0),(1.0-a)/max(b,1e-9))),vec3(1.0),step(1.0,a));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",_3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=dst.rgb,b=src.rgb;vec3 c=step(0.0,a)*mix(min(vec3(1.0),a/max(1.0-b,1e-9)),vec3(1.0),step(1.0,b));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",E3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=min(dst.rgb,src.rgb);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",S3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=abs(dst.rgb-src.rgb);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",x3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb/max(src.rgb,1e-9);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",T3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb+src.rgb-2.0*dst.rgb*src.rgb;return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",M3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=min(dst.rgb,1.0);vec3 b=min(src.rgb,1.0);vec3 c=mix(2.0*a*b,1.0-2.0*(1.0-a)*(1.0-b),step(0.5,b));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",y3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=step(1.0,dst.rgb+src.rgb);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",b3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=RGBToHSL(dst.rgb);vec3 b=RGBToHSL(src.rgb);vec3 c=HSLToRGB(vec3(b.x,a.yz));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",A3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=max(1.0-src.rgb,0.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",R3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=src.rgb*max(1.0-dst.rgb,0.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",C3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=max(dst.rgb,src.rgb);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",U3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=clamp(src.rgb+dst.rgb-1.0,0.0,1.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",D3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=min(dst.rgb+src.rgb,1.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",w3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=clamp(2.0*src.rgb+dst.rgb-1.0,0.0,1.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",N3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=RGBToHSL(dst.rgb);vec3 b=RGBToHSL(src.rgb);vec3 c=HSLToRGB(vec3(a.xy,b.z));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",L3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb*src.rgb;return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",O3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=max(1.0-abs(1.0-dst.rgb-src.rgb),0.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",P3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){return mix(dst,src,opacity);}",I3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=2.0*src.rgb*dst.rgb;vec3 b=1.0-2.0*(1.0-src.rgb)*(1.0-dst.rgb);vec3 c=mix(a,b,step(0.5,dst.rgb));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",B3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 src2=2.0*src.rgb;vec3 c=mix(mix(src2,dst.rgb,step(0.5*dst.rgb,src.rgb)),max(src2-1.0,vec3(0.0)),step(dst.rgb,src2-1.0));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",F3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=min(dst.rgb*dst.rgb/max(1.0-src.rgb,1e-9),1.0);vec3 c=mix(a,src.rgb,step(1.0,src.rgb));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",H3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 a=RGBToHSL(dst.rgb);vec3 b=RGBToHSL(src.rgb);vec3 c=HSLToRGB(vec3(a.x,b.y,a.z));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",z3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=dst.rgb+src.rgb-min(dst.rgb*src.rgb,1.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",G3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 src2=2.0*src.rgb;vec3 d=dst.rgb+(src2-1.0);vec3 w=step(0.5,src.rgb);vec3 a=dst.rgb-(1.0-src2)*dst.rgb*(1.0-dst.rgb);vec3 b=mix(d*(sqrt(dst.rgb)-dst.rgb),d*dst.rgb*((16.0*dst.rgb-12.0)*dst.rgb+3.0),w*(1.0-step(0.25,dst.rgb)));vec3 c=mix(a,b,w);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",V3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){return src;}",X3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=max(dst.rgb-src.rgb,0.0);return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",W3="vec4 blend(const in vec4 dst,const in vec4 src,const in float opacity){vec3 c=mix(max(1.0-min((1.0-dst.rgb)/(2.0*src.rgb),1.0),0.0),min(dst.rgb/(2.0*(1.0-src.rgb)),1.0),step(0.5,src.rgb));return mix(dst,vec4(c,max(dst.a,src.a)),opacity);}",k3=new Map([[Gt.ADD,h3],[Gt.ALPHA,p3],[Gt.AVERAGE,m3],[Gt.COLOR,v3],[Gt.COLOR_BURN,g3],[Gt.COLOR_DODGE,_3],[Gt.DARKEN,E3],[Gt.DIFFERENCE,S3],[Gt.DIVIDE,x3],[Gt.DST,null],[Gt.EXCLUSION,T3],[Gt.HARD_LIGHT,M3],[Gt.HARD_MIX,y3],[Gt.HUE,b3],[Gt.INVERT,A3],[Gt.INVERT_RGB,R3],[Gt.LIGHTEN,C3],[Gt.LINEAR_BURN,U3],[Gt.LINEAR_DODGE,D3],[Gt.LINEAR_LIGHT,w3],[Gt.LUMINOSITY,N3],[Gt.MULTIPLY,L3],[Gt.NEGATION,O3],[Gt.NORMAL,P3],[Gt.OVERLAY,I3],[Gt.PIN_LIGHT,B3],[Gt.REFLECT,F3],[Gt.SATURATION,H3],[Gt.SCREEN,z3],[Gt.SOFT_LIGHT,G3],[Gt.SRC,V3],[Gt.SUBTRACT,X3],[Gt.VIVID_LIGHT,W3]]),j3=class extends Lo{constructor(e,a=1){super(),this._blendFunction=e,this.opacity=new At(a)}getOpacity(){return this.opacity.value}setOpacity(e){this.opacity.value=e}get blendFunction(){return this._blendFunction}set blendFunction(e){this._blendFunction=e,this.dispatchEvent({type:"change"})}getBlendFunction(){return this.blendFunction}setBlendFunction(e){this.blendFunction=e}getShaderCode(){return k3.get(this.blendFunction)}},wo=class extends Lo{constructor(e,a,{attributes:i=Nr.NONE,blendFunction:s=Gt.NORMAL,defines:o=new Map,uniforms:c=new Map,extensions:u=null,vertexShader:d=null}={}){super(),this.name=e,this.renderer=null,this.attributes=i,this.fragmentShader=a,this.vertexShader=d,this.defines=o,this.uniforms=c,this.extensions=u,this.blendMode=new j3(s),this.blendMode.addEventListener("change",h=>this.setChanged()),this._inputColorSpace=oa,this._outputColorSpace=Da}get inputColorSpace(){return this._inputColorSpace}set inputColorSpace(e){this._inputColorSpace=e,this.setChanged()}get outputColorSpace(){return this._outputColorSpace}set outputColorSpace(e){this._outputColorSpace=e,this.setChanged()}set mainScene(e){}set mainCamera(e){}getName(){return this.name}setRenderer(e){this.renderer=e}getDefines(){return this.defines}getUniforms(){return this.uniforms}getExtensions(){return this.extensions}getBlendMode(){return this.blendMode}getAttributes(){return this.attributes}setAttributes(e){this.attributes=e,this.setChanged()}getFragmentShader(){return this.fragmentShader}setFragmentShader(e){this.fragmentShader=e,this.setChanged()}getVertexShader(){return this.vertexShader}setVertexShader(e){this.vertexShader=e,this.setChanged()}setChanged(){this.dispatchEvent({type:"change"})}setDepthTexture(e,a=Gr){}update(e,a,i){}setSize(e,a){}initialize(e,a,i){}dispose(){for(const e of Object.keys(this)){const a=this[e];(a instanceof xn||a instanceof kd||a instanceof qi||a instanceof pi)&&this[e].dispose()}}},ch={MEDIUM:2,LARGE:3},Y3=`#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;void main(){vec4 sum=texture2D(inputBuffer,vUv0);sum+=texture2D(inputBuffer,vUv1);sum+=texture2D(inputBuffer,vUv2);sum+=texture2D(inputBuffer,vUv3);gl_FragColor=sum*0.25;
#include <colorspace_fragment>
}`,q3="uniform vec4 texelSize;uniform float kernel;uniform float scale;varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;void main(){vec2 uv=position.xy*0.5+0.5;vec2 dUv=(texelSize.xy*vec2(kernel)+texelSize.zw)*scale;vUv0=vec2(uv.x-dUv.x,uv.y+dUv.y);vUv1=vec2(uv.x+dUv.x,uv.y+dUv.y);vUv2=vec2(uv.x+dUv.x,uv.y-dUv.y);vUv3=vec2(uv.x-dUv.x,uv.y-dUv.y);gl_Position=vec4(position.xy,1.0,1.0);}",Z3=[new Float32Array([0,0]),new Float32Array([0,1,1]),new Float32Array([0,1,1,2]),new Float32Array([0,1,2,2,3]),new Float32Array([0,1,2,3,4,4,5]),new Float32Array([0,1,2,3,4,5,7,8,9,10])],K3=class extends On{constructor(e=new qn){super({name:"KawaseBlurMaterial",uniforms:{inputBuffer:new At(null),texelSize:new At(new qn),scale:new At(1),kernel:new At(0)},blending:Zn,toneMapped:!1,depthWrite:!1,depthTest:!1,fragmentShader:Y3,vertexShader:q3}),this.setTexelSize(e.x,e.y),this.kernelSize=ch.MEDIUM}set inputBuffer(e){this.uniforms.inputBuffer.value=e}setInputBuffer(e){this.inputBuffer=e}get kernelSequence(){return Z3[this.kernelSize]}get scale(){return this.uniforms.scale.value}set scale(e){this.uniforms.scale.value=e}getScale(){return this.uniforms.scale.value}setScale(e){this.uniforms.scale.value=e}getKernel(){return null}get kernel(){return this.uniforms.kernel.value}set kernel(e){this.uniforms.kernel.value=e}setKernel(e){this.kernel=e}setTexelSize(e,a){this.uniforms.texelSize.value.set(e,a,e*.5,a*.5)}setSize(e,a){const i=1/e,s=1/a;this.uniforms.texelSize.value.set(i,s,i*.5,s*.5)}},Q3=class extends pi{constructor({kernelSize:e=ch.MEDIUM,resolutionScale:a=.5,width:i=li.AUTO_SIZE,height:s=li.AUTO_SIZE,resolutionX:o=i,resolutionY:c=s}={}){super("KawaseBlurPass"),this.renderTargetA=new xn(1,1,{depthBuffer:!1}),this.renderTargetA.texture.name="Blur.Target.A",this.renderTargetB=this.renderTargetA.clone(),this.renderTargetB.texture.name="Blur.Target.B";const u=this.resolution=new li(this,o,c,a);u.addEventListener("change",d=>this.setSize(u.baseWidth,u.baseHeight)),this._blurMaterial=new K3,this._blurMaterial.kernelSize=e,this.copyMaterial=new H_}getResolution(){return this.resolution}get blurMaterial(){return this._blurMaterial}set blurMaterial(e){this._blurMaterial=e}get dithering(){return this.copyMaterial.dithering}set dithering(e){this.copyMaterial.dithering=e}get kernelSize(){return this.blurMaterial.kernelSize}set kernelSize(e){this.blurMaterial.kernelSize=e}get width(){return this.resolution.width}set width(e){this.resolution.preferredWidth=e}get height(){return this.resolution.height}set height(e){this.resolution.preferredHeight=e}get scale(){return this.blurMaterial.scale}set scale(e){this.blurMaterial.scale=e}getScale(){return this.blurMaterial.scale}setScale(e){this.blurMaterial.scale=e}getKernelSize(){return this.kernelSize}setKernelSize(e){this.kernelSize=e}getResolutionScale(){return this.resolution.scale}setResolutionScale(e){this.resolution.scale=e}render(e,a,i,s,o){const c=this.scene,u=this.camera,d=this.renderTargetA,h=this.renderTargetB,g=this.blurMaterial,_=g.kernelSequence;let m=a;this.fullscreenMaterial=g;for(let E=0,M=_.length;E<M;++E){const R=(E&1)===0?d:h;g.kernel=_[E],g.inputBuffer=m.texture,e.setRenderTarget(R),e.render(c,u),m=R}this.fullscreenMaterial=this.copyMaterial,this.copyMaterial.inputBuffer=m.texture,e.setRenderTarget(this.renderToScreen?null:i),e.render(c,u)}setSize(e,a){const i=this.resolution;i.setBaseSize(e,a);const s=i.width,o=i.height;this.renderTargetA.setSize(s,o),this.renderTargetB.setSize(s,o),this.blurMaterial.setSize(e,a)}initialize(e,a,i){i!==void 0&&(this.renderTargetA.texture.type=i,this.renderTargetB.texture.type=i,i!==Ln?(this.blurMaterial.defines.FRAMEBUFFER_PRECISION_HIGH="1",this.copyMaterial.defines.FRAMEBUFFER_PRECISION_HIGH="1"):e!==null&&e.outputColorSpace===Cn&&(this.renderTargetA.texture.colorSpace=Cn,this.renderTargetB.texture.colorSpace=Cn))}static get AUTO_SIZE(){return li.AUTO_SIZE}},J3=`#include <common>
#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
#ifdef RANGE
uniform vec2 range;
#elif defined(THRESHOLD)
uniform float threshold;uniform float smoothing;
#endif
varying vec2 vUv;void main(){vec4 texel=texture2D(inputBuffer,vUv);float l=luminance(texel.rgb);float mask=1.0;
#ifdef RANGE
float low=step(range.x,l);float high=step(l,range.y);mask=low*high;
#elif defined(THRESHOLD)
mask=smoothstep(threshold,threshold+smoothing,l);
#endif
#ifdef COLOR
gl_FragColor=texel*mask;
#else
gl_FragColor=vec4(l*mask);
#endif
}`,$3=class extends On{constructor(e=!1,a=null){super({name:"LuminanceMaterial",defines:{THREE_REVISION:Us.replace(/\D+/g,"")},uniforms:{inputBuffer:new At(null),threshold:new At(0),smoothing:new At(1),range:new At(null)},blending:Zn,toneMapped:!1,depthWrite:!1,depthTest:!1,fragmentShader:J3,vertexShader:lh}),this.colorOutput=e,this.luminanceRange=a}set inputBuffer(e){this.uniforms.inputBuffer.value=e}setInputBuffer(e){this.uniforms.inputBuffer.value=e}get threshold(){return this.uniforms.threshold.value}set threshold(e){this.smoothing>0||e>0?this.defines.THRESHOLD="1":delete this.defines.THRESHOLD,this.uniforms.threshold.value=e}getThreshold(){return this.threshold}setThreshold(e){this.threshold=e}get smoothing(){return this.uniforms.smoothing.value}set smoothing(e){this.threshold>0||e>0?this.defines.THRESHOLD="1":delete this.defines.THRESHOLD,this.uniforms.smoothing.value=e}getSmoothingFactor(){return this.smoothing}setSmoothingFactor(e){this.smoothing=e}get useThreshold(){return this.threshold>0||this.smoothing>0}set useThreshold(e){}get colorOutput(){return this.defines.COLOR!==void 0}set colorOutput(e){e?this.defines.COLOR="1":delete this.defines.COLOR,this.needsUpdate=!0}isColorOutputEnabled(e){return this.colorOutput}setColorOutputEnabled(e){this.colorOutput=e}get useRange(){return this.luminanceRange!==null}set useRange(e){this.luminanceRange=null}get luminanceRange(){return this.uniforms.range.value}set luminanceRange(e){e!==null?this.defines.RANGE="1":delete this.defines.RANGE,this.uniforms.range.value=e,this.needsUpdate=!0}getLuminanceRange(){return this.luminanceRange}setLuminanceRange(e){this.luminanceRange=e}},V_=class extends pi{constructor({renderTarget:e,luminanceRange:a,colorOutput:i,resolutionScale:s=1,width:o=li.AUTO_SIZE,height:c=li.AUTO_SIZE,resolutionX:u=o,resolutionY:d=c}={}){super("LuminancePass"),this.fullscreenMaterial=new $3(i,a),this.needsSwap=!1,this.renderTarget=e,this.renderTarget===void 0&&(this.renderTarget=new xn(1,1,{depthBuffer:!1}),this.renderTarget.texture.name="LuminancePass.Target");const h=this.resolution=new li(this,u,d,s);h.addEventListener("change",g=>this.setSize(h.baseWidth,h.baseHeight))}get texture(){return this.renderTarget.texture}getTexture(){return this.renderTarget.texture}getResolution(){return this.resolution}render(e,a,i,s,o){const c=this.fullscreenMaterial;c.inputBuffer=a.texture,e.setRenderTarget(this.renderToScreen?null:this.renderTarget),e.render(this.scene,this.camera)}setSize(e,a){const i=this.resolution;i.setBaseSize(e,a),this.renderTarget.setSize(i.width,i.height)}initialize(e,a,i){i!==void 0&&i!==Ln&&(this.renderTarget.texture.type=i,this.fullscreenMaterial.defines.FRAMEBUFFER_PRECISION_HIGH="1")}},eU=`#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
#define WEIGHT_INNER 0.125
#define WEIGHT_OUTER 0.0555555
varying vec2 vUv;varying vec2 vUv00;varying vec2 vUv01;varying vec2 vUv02;varying vec2 vUv03;varying vec2 vUv04;varying vec2 vUv05;varying vec2 vUv06;varying vec2 vUv07;varying vec2 vUv08;varying vec2 vUv09;varying vec2 vUv10;varying vec2 vUv11;float clampToBorder(const in vec2 uv){return float(uv.s>=0.0&&uv.s<=1.0&&uv.t>=0.0&&uv.t<=1.0);}void main(){vec4 c=vec4(0.0);vec4 w=WEIGHT_INNER*vec4(clampToBorder(vUv00),clampToBorder(vUv01),clampToBorder(vUv02),clampToBorder(vUv03));c+=w.x*texture2D(inputBuffer,vUv00);c+=w.y*texture2D(inputBuffer,vUv01);c+=w.z*texture2D(inputBuffer,vUv02);c+=w.w*texture2D(inputBuffer,vUv03);w=WEIGHT_OUTER*vec4(clampToBorder(vUv04),clampToBorder(vUv05),clampToBorder(vUv06),clampToBorder(vUv07));c+=w.x*texture2D(inputBuffer,vUv04);c+=w.y*texture2D(inputBuffer,vUv05);c+=w.z*texture2D(inputBuffer,vUv06);c+=w.w*texture2D(inputBuffer,vUv07);w=WEIGHT_OUTER*vec4(clampToBorder(vUv08),clampToBorder(vUv09),clampToBorder(vUv10),clampToBorder(vUv11));c+=w.x*texture2D(inputBuffer,vUv08);c+=w.y*texture2D(inputBuffer,vUv09);c+=w.z*texture2D(inputBuffer,vUv10);c+=w.w*texture2D(inputBuffer,vUv11);c+=WEIGHT_OUTER*texture2D(inputBuffer,vUv);gl_FragColor=c;
#include <colorspace_fragment>
}`,tU="uniform vec2 texelSize;varying vec2 vUv;varying vec2 vUv00;varying vec2 vUv01;varying vec2 vUv02;varying vec2 vUv03;varying vec2 vUv04;varying vec2 vUv05;varying vec2 vUv06;varying vec2 vUv07;varying vec2 vUv08;varying vec2 vUv09;varying vec2 vUv10;varying vec2 vUv11;void main(){vUv=position.xy*0.5+0.5;vUv00=vUv+texelSize*vec2(-1.0,1.0);vUv01=vUv+texelSize*vec2(1.0,1.0);vUv02=vUv+texelSize*vec2(-1.0,-1.0);vUv03=vUv+texelSize*vec2(1.0,-1.0);vUv04=vUv+texelSize*vec2(-2.0,2.0);vUv05=vUv+texelSize*vec2(0.0,2.0);vUv06=vUv+texelSize*vec2(2.0,2.0);vUv07=vUv+texelSize*vec2(-2.0,0.0);vUv08=vUv+texelSize*vec2(2.0,0.0);vUv09=vUv+texelSize*vec2(-2.0,-2.0);vUv10=vUv+texelSize*vec2(0.0,-2.0);vUv11=vUv+texelSize*vec2(2.0,-2.0);gl_Position=vec4(position.xy,1.0,1.0);}",nU=class extends On{constructor(){super({name:"DownsamplingMaterial",uniforms:{inputBuffer:new At(null),texelSize:new At(new Xt)},blending:Zn,toneMapped:!1,depthWrite:!1,depthTest:!1,fragmentShader:eU,vertexShader:tU})}set inputBuffer(e){this.uniforms.inputBuffer.value=e}setSize(e,a){this.uniforms.texelSize.value.set(1/e,1/a)}},iU=`#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;uniform mediump sampler2D supportBuffer;
#else
uniform lowp sampler2D inputBuffer;uniform lowp sampler2D supportBuffer;
#endif
uniform float radius;varying vec2 vUv;varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;varying vec2 vUv4;varying vec2 vUv5;varying vec2 vUv6;varying vec2 vUv7;void main(){vec4 c=vec4(0.0);c+=texture2D(inputBuffer,vUv0)*0.0625;c+=texture2D(inputBuffer,vUv1)*0.125;c+=texture2D(inputBuffer,vUv2)*0.0625;c+=texture2D(inputBuffer,vUv3)*0.125;c+=texture2D(inputBuffer,vUv)*0.25;c+=texture2D(inputBuffer,vUv4)*0.125;c+=texture2D(inputBuffer,vUv5)*0.0625;c+=texture2D(inputBuffer,vUv6)*0.125;c+=texture2D(inputBuffer,vUv7)*0.0625;vec4 baseColor=texture2D(supportBuffer,vUv);gl_FragColor=mix(baseColor,c,radius);
#include <colorspace_fragment>
}`,aU="uniform vec2 texelSize;varying vec2 vUv;varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;varying vec2 vUv4;varying vec2 vUv5;varying vec2 vUv6;varying vec2 vUv7;void main(){vUv=position.xy*0.5+0.5;vUv0=vUv+texelSize*vec2(-1.0,1.0);vUv1=vUv+texelSize*vec2(0.0,1.0);vUv2=vUv+texelSize*vec2(1.0,1.0);vUv3=vUv+texelSize*vec2(-1.0,0.0);vUv4=vUv+texelSize*vec2(1.0,0.0);vUv5=vUv+texelSize*vec2(-1.0,-1.0);vUv6=vUv+texelSize*vec2(0.0,-1.0);vUv7=vUv+texelSize*vec2(1.0,-1.0);gl_Position=vec4(position.xy,1.0,1.0);}",rU=class extends On{constructor(){super({name:"UpsamplingMaterial",uniforms:{inputBuffer:new At(null),supportBuffer:new At(null),texelSize:new At(new Xt),radius:new At(.85)},blending:Zn,toneMapped:!1,depthWrite:!1,depthTest:!1,fragmentShader:iU,vertexShader:aU})}set inputBuffer(e){this.uniforms.inputBuffer.value=e}set supportBuffer(e){this.uniforms.supportBuffer.value=e}get radius(){return this.uniforms.radius.value}set radius(e){this.uniforms.radius.value=e}setSize(e,a){this.uniforms.texelSize.value.set(1/e,1/a)}},sU=class extends pi{constructor(){super("MipmapBlurPass"),this.needsSwap=!1,this.renderTarget=new xn(1,1,{depthBuffer:!1}),this.renderTarget.texture.name="Upsampling.Mipmap0",this.downsamplingMipmaps=[],this.upsamplingMipmaps=[],this.downsamplingMaterial=new nU,this.upsamplingMaterial=new rU,this.resolution=new Xt}get texture(){return this.renderTarget.texture}get levels(){return this.downsamplingMipmaps.length}set levels(e){if(this.levels!==e){const a=this.renderTarget;this.dispose(),this.downsamplingMipmaps=[],this.upsamplingMipmaps=[];for(let i=0;i<e;++i){const s=a.clone();s.texture.name="Downsampling.Mipmap"+i,this.downsamplingMipmaps.push(s)}this.upsamplingMipmaps.push(a);for(let i=1,s=e-1;i<s;++i){const o=a.clone();o.texture.name="Upsampling.Mipmap"+i,this.upsamplingMipmaps.push(o)}this.setSize(this.resolution.x,this.resolution.y)}}get radius(){return this.upsamplingMaterial.radius}set radius(e){this.upsamplingMaterial.radius=e}render(e,a,i,s,o){const{scene:c,camera:u}=this,{downsamplingMaterial:d,upsamplingMaterial:h}=this,{downsamplingMipmaps:g,upsamplingMipmaps:_}=this;let m=a;this.fullscreenMaterial=d;for(let E=0,M=g.length;E<M;++E){const R=g[E];d.setSize(m.width,m.height),d.inputBuffer=m.texture,e.setRenderTarget(R),e.render(c,u),m=R}this.fullscreenMaterial=h;for(let E=_.length-1;E>=0;--E){const M=_[E];h.setSize(m.width,m.height),h.inputBuffer=m.texture,h.supportBuffer=g[E].texture,e.setRenderTarget(M),e.render(c,u),m=M}}setSize(e,a){const i=this.resolution;i.set(e,a);let s=i.width,o=i.height;for(let c=0,u=this.downsamplingMipmaps.length;c<u;++c)s=Math.round(s*.5),o=Math.round(o*.5),this.downsamplingMipmaps[c].setSize(s,o),c<this.upsamplingMipmaps.length&&this.upsamplingMipmaps[c].setSize(s,o)}initialize(e,a,i){if(i!==void 0){const s=this.downsamplingMipmaps.concat(this.upsamplingMipmaps);for(const o of s)o.texture.type=i;if(i!==Ln)this.downsamplingMaterial.defines.FRAMEBUFFER_PRECISION_HIGH="1",this.upsamplingMaterial.defines.FRAMEBUFFER_PRECISION_HIGH="1";else if(e!==null&&e.outputColorSpace===Cn)for(const o of s)o.texture.colorSpace=Cn}}dispose(){super.dispose();for(const e of this.downsamplingMipmaps.concat(this.upsamplingMipmaps))e.dispose()}},oU=`#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D map;
#else
uniform lowp sampler2D map;
#endif
uniform float intensity;void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){outputColor=texture2D(map,uv)*intensity;}`,lU=class extends wo{constructor({blendFunction:e=Gt.SCREEN,luminanceThreshold:a=1,luminanceSmoothing:i=.03,mipmapBlur:s=!0,intensity:o=1,radius:c=.85,levels:u=8,kernelSize:d=ch.LARGE,resolutionScale:h=.5,width:g=li.AUTO_SIZE,height:_=li.AUTO_SIZE,resolutionX:m=g,resolutionY:E=_}={}){super("BloomEffect",oU,{blendFunction:e,uniforms:new Map([["map",new At(null)],["intensity",new At(o)]])}),this.renderTarget=new xn(1,1,{depthBuffer:!1}),this.renderTarget.texture.name="Bloom.Target",this.blurPass=new Q3({kernelSize:d}),this.luminancePass=new V_({colorOutput:!0}),this.luminanceMaterial.threshold=a,this.luminanceMaterial.smoothing=i,this.mipmapBlurPass=new sU,this.mipmapBlurPass.enabled=s,this.mipmapBlurPass.radius=c,this.mipmapBlurPass.levels=u,this.uniforms.get("map").value=s?this.mipmapBlurPass.texture:this.renderTarget.texture;const M=this.resolution=new li(this,m,E,h);M.addEventListener("change",R=>this.setSize(M.baseWidth,M.baseHeight))}get texture(){return this.mipmapBlurPass.enabled?this.mipmapBlurPass.texture:this.renderTarget.texture}getTexture(){return this.texture}getResolution(){return this.resolution}getBlurPass(){return this.blurPass}getLuminancePass(){return this.luminancePass}get luminanceMaterial(){return this.luminancePass.fullscreenMaterial}getLuminanceMaterial(){return this.luminancePass.fullscreenMaterial}get width(){return this.resolution.width}set width(e){this.resolution.preferredWidth=e}get height(){return this.resolution.height}set height(e){this.resolution.preferredHeight=e}get dithering(){return this.blurPass.dithering}set dithering(e){this.blurPass.dithering=e}get kernelSize(){return this.blurPass.kernelSize}set kernelSize(e){this.blurPass.kernelSize=e}get distinction(){return console.warn(this.name,"distinction was removed"),1}set distinction(e){console.warn(this.name,"distinction was removed")}get intensity(){return this.uniforms.get("intensity").value}set intensity(e){this.uniforms.get("intensity").value=e}getIntensity(){return this.intensity}setIntensity(e){this.intensity=e}getResolutionScale(){return this.resolution.scale}setResolutionScale(e){this.resolution.scale=e}update(e,a,i){const s=this.renderTarget,o=this.luminancePass;o.enabled?(o.render(e,a),this.mipmapBlurPass.enabled?this.mipmapBlurPass.render(e,o.renderTarget):this.blurPass.render(e,o.renderTarget,s)):this.mipmapBlurPass.enabled?this.mipmapBlurPass.render(e,a):this.blurPass.render(e,a,s)}setSize(e,a){const i=this.resolution;i.setBaseSize(e,a),this.renderTarget.setSize(i.width,i.height),this.blurPass.resolution.copy(i),this.luminancePass.setSize(e,a),this.mipmapBlurPass.setSize(e,a)}initialize(e,a,i){this.blurPass.initialize(e,a,i),this.luminancePass.initialize(e,a,i),this.mipmapBlurPass.initialize(e,a,i),i!==void 0&&(this.renderTarget.texture.type=i,e!==null&&e.outputColorSpace===Cn&&(this.renderTarget.texture.colorSpace=Cn))}},X_=class extends pi{constructor(e,a,i=null){super("RenderPass",e,a),this.needsSwap=!1,this.clearPass=new G_,this.overrideMaterialManager=i===null?null:new Sv(i),this.ignoreBackground=!1,this.skipShadowMapUpdate=!1,this.selection=null}set mainScene(e){this.scene=e}set mainCamera(e){this.camera=e}get renderToScreen(){return super.renderToScreen}set renderToScreen(e){super.renderToScreen=e,this.clearPass.renderToScreen=e}get overrideMaterial(){const e=this.overrideMaterialManager;return e!==null?e.material:null}set overrideMaterial(e){const a=this.overrideMaterialManager;e!==null?a!==null?a.setMaterial(e):this.overrideMaterialManager=new Sv(e):a!==null&&(a.dispose(),this.overrideMaterialManager=null)}getOverrideMaterial(){return this.overrideMaterial}setOverrideMaterial(e){this.overrideMaterial=e}get clear(){return this.clearPass.enabled}set clear(e){this.clearPass.enabled=e}getSelection(){return this.selection}setSelection(e){this.selection=e}isBackgroundDisabled(){return this.ignoreBackground}setBackgroundDisabled(e){this.ignoreBackground=e}isShadowMapDisabled(){return this.skipShadowMapUpdate}setShadowMapDisabled(e){this.skipShadowMapUpdate=e}getClearPass(){return this.clearPass}render(e,a,i,s,o){const c=this.scene,u=this.camera,d=this.selection,h=u.layers.mask,g=c.background,_=e.shadowMap.autoUpdate,m=this.renderToScreen?null:a;d!==null&&u.layers.set(d.getLayer()),this.skipShadowMapUpdate&&(e.shadowMap.autoUpdate=!1),(this.ignoreBackground||this.clearPass.overrideClearColor!==null)&&(c.background=null),this.clearPass.enabled&&this.clearPass.render(e,a),e.setRenderTarget(m),this.overrideMaterialManager!==null?this.overrideMaterialManager.render(e,c,u):e.render(c,u),u.layers.mask=h,c.background=g,e.shadowMap.autoUpdate=_}},Si={LINEAR:0,REINHARD:1,REINHARD2:2,REINHARD2_ADAPTIVE:3,OPTIMIZED_CINEON:5,CINEON:5,ACES_FILMIC:6,AGX:7,NEUTRAL:8},uo={DEFAULT:0,ESKIL:1},cU=`#include <packing>
#ifdef GL_FRAGMENT_PRECISION_HIGH
uniform highp sampler2D depthBuffer;
#else
uniform mediump sampler2D depthBuffer;
#endif
#ifdef DOWNSAMPLE_NORMALS
uniform lowp sampler2D normalBuffer;
#endif
varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;float readDepth(const in vec2 uv){
#if DEPTH_PACKING == 3201
return unpackRGBAToDepth(texture2D(depthBuffer,uv));
#else
return texture2D(depthBuffer,uv).r;
#endif
}int findBestDepth(const in float samples[4]){float c=(samples[0]+samples[1]+samples[2]+samples[3])*0.25;float distances[4];distances[0]=abs(c-samples[0]);distances[1]=abs(c-samples[1]);distances[2]=abs(c-samples[2]);distances[3]=abs(c-samples[3]);float maxDistance=max(max(distances[0],distances[1]),max(distances[2],distances[3]));int remaining[3];int rejected[3];int i,j,k;for(i=0,j=0,k=0;i<4;++i){if(distances[i]<maxDistance){remaining[j++]=i;}else{rejected[k++]=i;}}for(;j<3;++j){remaining[j]=rejected[--k];}vec3 s=vec3(samples[remaining[0]],samples[remaining[1]],samples[remaining[2]]);c=(s.x+s.y+s.z)/3.0;distances[0]=abs(c-s.x);distances[1]=abs(c-s.y);distances[2]=abs(c-s.z);float minDistance=min(distances[0],min(distances[1],distances[2]));for(i=0;i<3;++i){if(distances[i]==minDistance){break;}}return remaining[i];}void main(){float d[4];d[0]=readDepth(vUv0);d[1]=readDepth(vUv1);d[2]=readDepth(vUv2);d[3]=readDepth(vUv3);int index=findBestDepth(d);
#ifdef DOWNSAMPLE_NORMALS
vec3 n[4];n[0]=texture2D(normalBuffer,vUv0).rgb;n[1]=texture2D(normalBuffer,vUv1).rgb;n[2]=texture2D(normalBuffer,vUv2).rgb;n[3]=texture2D(normalBuffer,vUv3).rgb;
#else
vec3 n[4];n[0]=vec3(0.0);n[1]=vec3(0.0);n[2]=vec3(0.0);n[3]=vec3(0.0);
#endif
gl_FragColor=vec4(n[index],d[index]);}`,uU="uniform vec2 texelSize;varying vec2 vUv0;varying vec2 vUv1;varying vec2 vUv2;varying vec2 vUv3;void main(){vec2 uv=position.xy*0.5+0.5;vUv0=uv;vUv1=vec2(uv.x,uv.y+texelSize.y);vUv2=vec2(uv.x+texelSize.x,uv.y);vUv3=uv+texelSize;gl_Position=vec4(position.xy,1.0,1.0);}",fU=class extends On{constructor(){super({name:"DepthDownsamplingMaterial",defines:{DEPTH_PACKING:"0"},uniforms:{depthBuffer:new At(null),normalBuffer:new At(null),texelSize:new At(new Xt)},blending:Zn,toneMapped:!1,depthWrite:!1,depthTest:!1,fragmentShader:cU,vertexShader:uU})}set depthBuffer(e){this.uniforms.depthBuffer.value=e}set depthPacking(e){this.defines.DEPTH_PACKING=e.toFixed(0),this.needsUpdate=!0}setDepthBuffer(e,a=Gr){this.depthBuffer=e,this.depthPacking=a}set normalBuffer(e){this.uniforms.normalBuffer.value=e,e!==null?this.defines.DOWNSAMPLE_NORMALS="1":delete this.defines.DOWNSAMPLE_NORMALS,this.needsUpdate=!0}setNormalBuffer(e){this.normalBuffer=e}setTexelSize(e,a){this.uniforms.texelSize.value.set(e,a)}setSize(e,a){this.uniforms.texelSize.value.set(1/e,1/a)}},dU=class extends pi{constructor({normalBuffer:e=null,resolutionScale:a=.5,width:i=li.AUTO_SIZE,height:s=li.AUTO_SIZE,resolutionX:o=i,resolutionY:c=s}={}){super("DepthDownsamplingPass");const u=new fU;u.normalBuffer=e,this.fullscreenMaterial=u,this.needsDepthTexture=!0,this.needsSwap=!1,this.renderTarget=new xn(1,1,{minFilter:xi,magFilter:xi,depthBuffer:!1,type:zn}),this.renderTarget.texture.name="DepthDownsamplingPass.Target",this.renderTarget.texture.generateMipmaps=!1;const d=this.resolution=new li(this,o,c,a);d.addEventListener("change",h=>this.setSize(d.baseWidth,d.baseHeight))}get texture(){return this.renderTarget.texture}getTexture(){return this.renderTarget.texture}getResolution(){return this.resolution}setDepthTexture(e,a=Gr){this.fullscreenMaterial.depthBuffer=e,this.fullscreenMaterial.depthPacking=a}render(e,a,i,s,o){e.setRenderTarget(this.renderToScreen?null:this.renderTarget),e.render(this.scene,this.camera)}setSize(e,a){const i=this.resolution;i.setBaseSize(e,a),this.renderTarget.setSize(i.width,i.height),this.fullscreenMaterial.setSize(e,a)}initialize(e,a,i){const s=e.getContext();if(!(s.getExtension("EXT_color_buffer_float")||s.getExtension("EXT_color_buffer_half_float")))throw new Error("Rendering to float texture is not supported.")}},hU=`#include <packing>
#define packFloatToRGBA(v) packDepthToRGBA(v)
#define unpackRGBAToFloat(v) unpackRGBAToDepth(v)
uniform lowp sampler2D luminanceBuffer0;uniform lowp sampler2D luminanceBuffer1;uniform float minLuminance;uniform float deltaTime;uniform float tau;varying vec2 vUv;void main(){float l0=unpackRGBAToFloat(texture2D(luminanceBuffer0,vUv));
#if __VERSION__ < 300
float l1=texture2DLodEXT(luminanceBuffer1,vUv,MIP_LEVEL_1X1).r;
#else
float l1=textureLod(luminanceBuffer1,vUv,MIP_LEVEL_1X1).r;
#endif
l0=max(minLuminance,l0);l1=max(minLuminance,l1);float adaptedLum=l0+(l1-l0)*(1.0-exp(-deltaTime*tau));gl_FragColor=(adaptedLum==1.0)?vec4(1.0):packFloatToRGBA(adaptedLum);}`,pU=class extends On{constructor(){super({name:"AdaptiveLuminanceMaterial",defines:{MIP_LEVEL_1X1:"0.0"},uniforms:{luminanceBuffer0:new At(null),luminanceBuffer1:new At(null),minLuminance:new At(.01),deltaTime:new At(0),tau:new At(1)},extensions:{shaderTextureLOD:!0},blending:Zn,toneMapped:!1,depthWrite:!1,depthTest:!1,fragmentShader:hU,vertexShader:lh})}set luminanceBuffer0(e){this.uniforms.luminanceBuffer0.value=e}setLuminanceBuffer0(e){this.uniforms.luminanceBuffer0.value=e}set luminanceBuffer1(e){this.uniforms.luminanceBuffer1.value=e}setLuminanceBuffer1(e){this.uniforms.luminanceBuffer1.value=e}set mipLevel1x1(e){this.defines.MIP_LEVEL_1X1=e.toFixed(1),this.needsUpdate=!0}setMipLevel1x1(e){this.mipLevel1x1=e}set deltaTime(e){this.uniforms.deltaTime.value=e}setDeltaTime(e){this.uniforms.deltaTime.value=e}get minLuminance(){return this.uniforms.minLuminance.value}set minLuminance(e){this.uniforms.minLuminance.value=e}getMinLuminance(){return this.uniforms.minLuminance.value}setMinLuminance(e){this.uniforms.minLuminance.value=e}get adaptationRate(){return this.uniforms.tau.value}set adaptationRate(e){this.uniforms.tau.value=e}getAdaptationRate(){return this.uniforms.tau.value}setAdaptationRate(e){this.uniforms.tau.value=e}},mU=class extends pi{constructor(e,{minLuminance:a=.01,adaptationRate:i=1}={}){super("AdaptiveLuminancePass"),this.fullscreenMaterial=new pU,this.needsSwap=!1,this.renderTargetPrevious=new xn(1,1,{minFilter:xi,magFilter:xi,depthBuffer:!1}),this.renderTargetPrevious.texture.name="Luminance.Previous";const s=this.fullscreenMaterial;s.luminanceBuffer0=this.renderTargetPrevious.texture,s.luminanceBuffer1=e,s.minLuminance=a,s.adaptationRate=i,this.renderTargetAdapted=this.renderTargetPrevious.clone(),this.renderTargetAdapted.texture.name="Luminance.Adapted",this.copyPass=new z_(this.renderTargetPrevious,!1)}get texture(){return this.renderTargetAdapted.texture}getTexture(){return this.renderTargetAdapted.texture}set mipLevel1x1(e){this.fullscreenMaterial.mipLevel1x1=e}get adaptationRate(){return this.fullscreenMaterial.adaptationRate}set adaptationRate(e){this.fullscreenMaterial.adaptationRate=e}render(e,a,i,s,o){this.fullscreenMaterial.deltaTime=s,e.setRenderTarget(this.renderToScreen?null:this.renderTargetAdapted),e.render(this.scene,this.camera),this.copyPass.render(e,this.renderTargetAdapted)}},vU=`#include <tonemapping_pars_fragment>
uniform float whitePoint;
#if TONE_MAPPING_MODE == 2 || TONE_MAPPING_MODE == 3
uniform float middleGrey;
#if TONE_MAPPING_MODE == 3
uniform lowp sampler2D luminanceBuffer;
#else
uniform float averageLuminance;
#endif
vec3 Reinhard2ToneMapping(vec3 color){color*=toneMappingExposure;float l=luminance(color);
#if TONE_MAPPING_MODE == 3
float lumAvg=unpackRGBAToFloat(texture2D(luminanceBuffer,vec2(0.5)));
#else
float lumAvg=averageLuminance;
#endif
float lumScaled=(l*middleGrey)/max(lumAvg,1e-6);float lumCompressed=lumScaled*(1.0+lumScaled/(whitePoint*whitePoint));lumCompressed/=(1.0+lumScaled);return clamp(lumCompressed*color,0.0,1.0);}
#elif TONE_MAPPING_MODE == 4
#define A 0.15
#define B 0.50
#define C 0.10
#define D 0.20
#define E 0.02
#define F 0.30
vec3 Uncharted2Helper(const in vec3 x){return((x*(A*x+C*B)+D*E)/(x*(A*x+B)+D*F))-E/F;}vec3 Uncharted2ToneMapping(vec3 color){color*=toneMappingExposure;return clamp(Uncharted2Helper(color)/Uncharted2Helper(vec3(whitePoint)),0.0,1.0);}
#endif
void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){
#if TONE_MAPPING_MODE == 2 || TONE_MAPPING_MODE == 3
outputColor=vec4(Reinhard2ToneMapping(inputColor.rgb),inputColor.a);
#elif TONE_MAPPING_MODE == 4
outputColor=vec4(Uncharted2ToneMapping(inputColor.rgb),inputColor.a);
#else
outputColor=vec4(toneMapping(inputColor.rgb),inputColor.a);
#endif
}`,gU=class extends wo{constructor({blendFunction:e=Gt.SRC,adaptive:a=!1,mode:i=a?Si.REINHARD2_ADAPTIVE:Si.AGX,resolution:s=256,maxLuminance:o=4,whitePoint:c=o,middleGrey:u=.6,minLuminance:d=.01,averageLuminance:h=1,adaptationRate:g=1}={}){super("ToneMappingEffect",vU,{blendFunction:e,uniforms:new Map([["luminanceBuffer",new At(null)],["maxLuminance",new At(o)],["whitePoint",new At(c)],["middleGrey",new At(u)],["averageLuminance",new At(h)]])}),this.renderTargetLuminance=new xn(1,1,{minFilter:Cr,depthBuffer:!1}),this.renderTargetLuminance.texture.generateMipmaps=!0,this.renderTargetLuminance.texture.name="Luminance",this.luminancePass=new V_({renderTarget:this.renderTargetLuminance}),this.adaptiveLuminancePass=new mU(this.luminancePass.texture,{minLuminance:d,adaptationRate:g}),this.uniforms.get("luminanceBuffer").value=this.adaptiveLuminancePass.texture,this.resolution=s,this.mode=i}get mode(){return Number(this.defines.get("TONE_MAPPING_MODE"))}set mode(e){if(this.mode===e)return;const i=Us.replace(/\D+/g,"")>=168?"CineonToneMapping(texel)":"OptimizedCineonToneMapping(texel)";switch(this.defines.clear(),this.defines.set("TONE_MAPPING_MODE",e.toFixed(0)),e){case Si.LINEAR:this.defines.set("toneMapping(texel)","LinearToneMapping(texel)");break;case Si.REINHARD:this.defines.set("toneMapping(texel)","ReinhardToneMapping(texel)");break;case Si.CINEON:case Si.OPTIMIZED_CINEON:this.defines.set("toneMapping(texel)",i);break;case Si.ACES_FILMIC:this.defines.set("toneMapping(texel)","ACESFilmicToneMapping(texel)");break;case Si.AGX:this.defines.set("toneMapping(texel)","AgXToneMapping(texel)");break;case Si.NEUTRAL:this.defines.set("toneMapping(texel)","NeutralToneMapping(texel)");break;default:this.defines.set("toneMapping(texel)","texel");break}this.adaptiveLuminancePass.enabled=e===Si.REINHARD2_ADAPTIVE,this.setChanged()}getMode(){return this.mode}setMode(e){this.mode=e}get whitePoint(){return this.uniforms.get("whitePoint").value}set whitePoint(e){this.uniforms.get("whitePoint").value=e}get middleGrey(){return this.uniforms.get("middleGrey").value}set middleGrey(e){this.uniforms.get("middleGrey").value=e}get averageLuminance(){return this.uniforms.get("averageLuminance").value}set averageLuminance(e){this.uniforms.get("averageLuminance").value=e}get adaptiveLuminanceMaterial(){return this.adaptiveLuminancePass.fullscreenMaterial}getAdaptiveLuminanceMaterial(){return this.adaptiveLuminanceMaterial}get resolution(){return this.luminancePass.resolution.width}set resolution(e){const a=Math.max(0,Math.ceil(Math.log2(e))),i=Math.pow(2,a);this.luminancePass.resolution.setPreferredSize(i,i),this.adaptiveLuminanceMaterial.mipLevel1x1=a}getResolution(){return this.resolution}setResolution(e){this.resolution=e}get adaptive(){return this.mode===Si.REINHARD2_ADAPTIVE}set adaptive(e){this.mode=e?Si.REINHARD2_ADAPTIVE:Si.REINHARD2}get adaptationRate(){return this.adaptiveLuminanceMaterial.adaptationRate}set adaptationRate(e){this.adaptiveLuminanceMaterial.adaptationRate=e}get distinction(){return console.warn(this.name,"distinction was removed."),1}set distinction(e){console.warn(this.name,"distinction was removed.")}update(e,a,i){this.adaptiveLuminancePass.enabled&&(this.luminancePass.render(e,a),this.adaptiveLuminancePass.render(e,null,null,i))}initialize(e,a,i){this.adaptiveLuminancePass.initialize(e,a,i)}},_U=`uniform float offset;uniform float darkness;void mainImage(const in vec4 inputColor,const in vec2 uv,out vec4 outputColor){const vec2 center=vec2(0.5);vec3 color=inputColor.rgb;
#if VIGNETTE_TECHNIQUE == 0
float d=distance(uv,center);color*=smoothstep(0.8,offset*0.799,d*(darkness+offset));
#else
vec2 coord=(uv-center)*vec2(offset);color=mix(color,vec3(1.0-darkness),dot(coord,coord));
#endif
outputColor=vec4(color,inputColor.a);}`,EU=class extends wo{constructor({blendFunction:e,eskil:a=!1,technique:i=a?uo.ESKIL:uo.DEFAULT,offset:s=.5,darkness:o=.5}={}){super("VignetteEffect",_U,{blendFunction:e,defines:new Map([["VIGNETTE_TECHNIQUE",i.toFixed(0)]]),uniforms:new Map([["offset",new At(s)],["darkness",new At(o)]])})}get technique(){return Number(this.defines.get("VIGNETTE_TECHNIQUE"))}set technique(e){this.technique!==e&&(this.defines.set("VIGNETTE_TECHNIQUE",e.toFixed(0)),this.setChanged())}get eskil(){return this.technique===uo.ESKIL}set eskil(e){this.technique=e?uo.ESKIL:uo.DEFAULT}getTechnique(){return this.technique}setTechnique(e){this.technique=e}get offset(){return this.uniforms.get("offset").value}set offset(e){this.uniforms.get("offset").value=e}getOffset(){return this.offset}setOffset(e){this.offset=e}get darkness(){return this.uniforms.get("darkness").value}set darkness(e){this.uniforms.get("darkness").value=e}getDarkness(){return this.darkness}setDarkness(e){this.darkness=e}},SU=`#include <common>
#include <packing>
#include <dithering_pars_fragment>
#define packFloatToRGBA(v) packDepthToRGBA(v)
#define unpackRGBAToFloat(v) unpackRGBAToDepth(v)
#ifdef FRAMEBUFFER_PRECISION_HIGH
uniform mediump sampler2D inputBuffer;
#else
uniform lowp sampler2D inputBuffer;
#endif
#if DEPTH_PACKING == 3201
uniform lowp sampler2D depthBuffer;
#elif defined(GL_FRAGMENT_PRECISION_HIGH)
uniform highp sampler2D depthBuffer;
#else
uniform mediump sampler2D depthBuffer;
#endif
uniform vec2 resolution;uniform vec2 texelSize;uniform float cameraNear;uniform float cameraFar;uniform float aspect;uniform float time;varying vec2 vUv;vec4 sRGBToLinear(const in vec4 value){return vec4(mix(pow(value.rgb*0.9478672986+vec3(0.0521327014),vec3(2.4)),value.rgb*0.0773993808,vec3(lessThanEqual(value.rgb,vec3(0.04045)))),value.a);}float readDepth(const in vec2 uv){
#if DEPTH_PACKING == 3201
float depth=unpackRGBAToDepth(texture2D(depthBuffer,uv));
#else
float depth=texture2D(depthBuffer,uv).r;
#endif
#if defined(USE_LOGARITHMIC_DEPTH_BUFFER) || defined(LOG_DEPTH)
float d=pow(2.0,depth*log2(cameraFar+1.0))-1.0;float a=cameraFar/(cameraFar-cameraNear);float b=cameraFar*cameraNear/(cameraNear-cameraFar);depth=a+b/d;
#elif defined(USE_REVERSED_DEPTH_BUFFER)
depth=1.0-depth;
#endif
return depth;}float getViewZ(const in float depth){
#ifdef PERSPECTIVE_CAMERA
return perspectiveDepthToViewZ(depth,cameraNear,cameraFar);
#else
return orthographicDepthToViewZ(depth,cameraNear,cameraFar);
#endif
}vec3 RGBToHCV(const in vec3 RGB){vec4 P=mix(vec4(RGB.bg,-1.0,2.0/3.0),vec4(RGB.gb,0.0,-1.0/3.0),step(RGB.b,RGB.g));vec4 Q=mix(vec4(P.xyw,RGB.r),vec4(RGB.r,P.yzx),step(P.x,RGB.r));float C=Q.x-min(Q.w,Q.y);float H=abs((Q.w-Q.y)/(6.0*C+EPSILON)+Q.z);return vec3(H,C,Q.x);}vec3 RGBToHSL(const in vec3 RGB){vec3 HCV=RGBToHCV(RGB);float L=HCV.z-HCV.y*0.5;float S=HCV.y/(1.0-abs(L*2.0-1.0)+EPSILON);return vec3(HCV.x,S,L);}vec3 HueToRGB(const in float H){float R=abs(H*6.0-3.0)-1.0;float G=2.0-abs(H*6.0-2.0);float B=2.0-abs(H*6.0-4.0);return clamp(vec3(R,G,B),0.0,1.0);}vec3 HSLToRGB(const in vec3 HSL){vec3 RGB=HueToRGB(HSL.x);float C=(1.0-abs(2.0*HSL.z-1.0))*HSL.y;return(RGB-0.5)*C+HSL.z;}FRAGMENT_HEAD void main(){FRAGMENT_MAIN_UV vec4 color0=texture2D(inputBuffer,UV);vec4 color1=vec4(0.0);FRAGMENT_MAIN_IMAGE color0.a=clamp(color0.a,0.0,1.0);gl_FragColor=color0;
#ifdef ENCODE_OUTPUT
#include <colorspace_fragment>
#endif
#include <dithering_fragment>
}`,xU="uniform vec2 resolution;uniform vec2 texelSize;uniform float cameraNear;uniform float cameraFar;uniform float aspect;uniform float time;varying vec2 vUv;VERTEX_HEAD void main(){vUv=position.xy*0.5+0.5;VERTEX_MAIN_SUPPORT gl_Position=vec4(position.xy,1.0,1.0);}",TU=class extends On{constructor(e,a,i,s,o=!1){super({name:"EffectMaterial",defines:{THREE_REVISION:Us.replace(/\D+/g,""),DEPTH_PACKING:"0",ENCODE_OUTPUT:"1"},uniforms:{inputBuffer:new At(null),depthBuffer:new At(null),resolution:new At(new Xt),texelSize:new At(new Xt),cameraNear:new At(.3),cameraFar:new At(1e3),aspect:new At(1),time:new At(0)},blending:Zn,toneMapped:!1,depthWrite:!1,depthTest:!1,dithering:o}),e&&this.setShaderParts(e),a&&this.setDefines(a),i&&this.setUniforms(i),this.copyCameraSettings(s)}set inputBuffer(e){this.uniforms.inputBuffer.value=e}setInputBuffer(e){this.uniforms.inputBuffer.value=e}get depthBuffer(){return this.uniforms.depthBuffer.value}set depthBuffer(e){this.uniforms.depthBuffer.value=e}get depthPacking(){return Number(this.defines.DEPTH_PACKING)}set depthPacking(e){this.defines.DEPTH_PACKING=e.toFixed(0),this.needsUpdate=!0}setDepthBuffer(e,a=Gr){this.depthBuffer=e,this.depthPacking=a}setShaderData(e){this.setShaderParts(e.shaderParts),this.setDefines(e.defines),this.setUniforms(e.uniforms),this.setExtensions(e.extensions)}setShaderParts(e){return this.fragmentShader=SU.replace(Jt.FRAGMENT_HEAD,e.get(Jt.FRAGMENT_HEAD)||"").replace(Jt.FRAGMENT_MAIN_UV,e.get(Jt.FRAGMENT_MAIN_UV)||"").replace(Jt.FRAGMENT_MAIN_IMAGE,e.get(Jt.FRAGMENT_MAIN_IMAGE)||""),this.vertexShader=xU.replace(Jt.VERTEX_HEAD,e.get(Jt.VERTEX_HEAD)||"").replace(Jt.VERTEX_MAIN_SUPPORT,e.get(Jt.VERTEX_MAIN_SUPPORT)||""),this.needsUpdate=!0,this}setDefines(e){for(const a of e.entries())this.defines[a[0]]=a[1];return this.needsUpdate=!0,this}setUniforms(e){for(const a of e.entries())this.uniforms[a[0]]=a[1];return this}setExtensions(e){this.extensions={};for(const a of e)this.extensions[a]=!0;return this}get encodeOutput(){return this.defines.ENCODE_OUTPUT!==void 0}set encodeOutput(e){this.encodeOutput!==e&&(e?this.defines.ENCODE_OUTPUT="1":delete this.defines.ENCODE_OUTPUT,this.needsUpdate=!0)}isOutputEncodingEnabled(e){return this.encodeOutput}setOutputEncodingEnabled(e){this.encodeOutput=e}get time(){return this.uniforms.time.value}set time(e){this.uniforms.time.value=e}setDeltaTime(e){this.uniforms.time.value+=e}adoptCameraSettings(e){this.copyCameraSettings(e)}copyCameraSettings(e){e&&(this.uniforms.cameraNear.value=e.near,this.uniforms.cameraFar.value=e.far,e instanceof va?this.defines.PERSPECTIVE_CAMERA="1":delete this.defines.PERSPECTIVE_CAMERA,this.needsUpdate=!0)}setSize(e,a){const i=this.uniforms;i.resolution.value.set(e,a),i.texelSize.value.set(1/e,1/a),i.aspect.value=e/a}static get Section(){return Jt}};function xv(e,a,i){for(const s of a){const o="$1"+e+s.charAt(0).toUpperCase()+s.slice(1),c=new RegExp("([^\\.])(\\b"+s+"\\b)","g");for(const u of i.entries())u[1]!==null&&i.set(u[0],u[1].replace(c,o))}}function MU(e,a,i){let s=a.getFragmentShader(),o=a.getVertexShader();const c=s!==void 0&&/mainImage/.test(s),u=s!==void 0&&/mainUv/.test(s);if(i.attributes|=a.getAttributes(),s===void 0)throw new Error(`Missing fragment shader (${a.name})`);if(u&&(i.attributes&Nr.CONVOLUTION)!==0)throw new Error(`Effects that transform UVs are incompatible with convolution effects (${a.name})`);if(!c&&!u)throw new Error(`Could not find mainImage or mainUv function (${a.name})`);{const d=/\w+\s+(\w+)\([\w\s,]*\)\s*{/g,h=i.shaderParts;let g=h.get(Jt.FRAGMENT_HEAD)||"",_=h.get(Jt.FRAGMENT_MAIN_UV)||"",m=h.get(Jt.FRAGMENT_MAIN_IMAGE)||"",E=h.get(Jt.VERTEX_HEAD)||"",M=h.get(Jt.VERTEX_MAIN_SUPPORT)||"";const R=new Set,C=new Set;if(u&&(_+=`	${e}MainUv(UV);
`,i.uvTransformation=!0),o!==null&&/mainSupport/.test(o)){const T=/mainSupport *\([\w\s]*?uv\s*?\)/.test(o);M+=`	${e}MainSupport(`,M+=T?`vUv);
`:`);
`;for(const D of o.matchAll(/(?:varying\s+\w+\s+([\S\s]*?);)/g))for(const U of D[1].split(/\s*,\s*/))i.varyings.add(U),R.add(U),C.add(U);for(const D of o.matchAll(d))C.add(D[1])}for(const T of s.matchAll(d))C.add(T[1]);for(const T of a.defines.keys())C.add(T.replace(/\([\w\s,]*\)/g,""));for(const T of a.uniforms.keys())C.add(T);C.delete("while"),C.delete("for"),C.delete("if"),a.uniforms.forEach((T,D)=>i.uniforms.set(e+D.charAt(0).toUpperCase()+D.slice(1),T)),a.defines.forEach((T,D)=>i.defines.set(e+D.charAt(0).toUpperCase()+D.slice(1),T));const S=new Map([["fragment",s],["vertex",o]]);xv(e,C,i.defines),xv(e,C,S),s=S.get("fragment"),o=S.get("vertex");const v=a.blendMode;if(i.blendModes.set(v.blendFunction,v),c){a.inputColorSpace!==null&&a.inputColorSpace!==i.colorSpace&&(m+=a.inputColorSpace===Cn?`color0 = sRGBTransferOETF(color0);
	`:`color0 = sRGBToLinear(color0);
	`),a.outputColorSpace!==Da?i.colorSpace=a.outputColorSpace:a.inputColorSpace!==null&&(i.colorSpace=a.inputColorSpace);const T=/MainImage *\([\w\s,]*?depth[\w\s,]*?\)/;m+=`${e}MainImage(color0, UV, `,(i.attributes&Nr.DEPTH)!==0&&T.test(s)&&(m+="depth, ",i.readDepth=!0),m+=`color1);
	`;const D=e+"BlendOpacity";i.uniforms.set(D,v.opacity),m+=`color0 = blend${v.blendFunction}(color0, color1, ${D});

	`,g+=`uniform float ${D};

`}if(g+=s+`
`,o!==null&&(E+=o+`
`),h.set(Jt.FRAGMENT_HEAD,g),h.set(Jt.FRAGMENT_MAIN_UV,_),h.set(Jt.FRAGMENT_MAIN_IMAGE,m),h.set(Jt.VERTEX_HEAD,E),h.set(Jt.VERTEX_MAIN_SUPPORT,M),a.extensions!==null)for(const T of a.extensions)i.extensions.add(T)}}var yU=class extends pi{constructor(e,...a){super("EffectPass"),this.fullscreenMaterial=new TU(null,null,null,e),this.listener=i=>this.handleEvent(i),this.effects=[],this.setEffects(a),this.skipRendering=!1,this.minTime=1,this.maxTime=Number.POSITIVE_INFINITY,this.timeScale=1}set mainScene(e){for(const a of this.effects)a.mainScene=e}set mainCamera(e){this.fullscreenMaterial.copyCameraSettings(e);for(const a of this.effects)a.mainCamera=e}get encodeOutput(){return this.fullscreenMaterial.encodeOutput}set encodeOutput(e){this.fullscreenMaterial.encodeOutput=e}get dithering(){return this.fullscreenMaterial.dithering}set dithering(e){const a=this.fullscreenMaterial;a.dithering=e,a.needsUpdate=!0}setEffects(e){for(const a of this.effects)a.removeEventListener("change",this.listener);this.effects=e.sort((a,i)=>i.attributes-a.attributes);for(const a of this.effects)a.addEventListener("change",this.listener)}updateMaterial(){const e=new d3;let a=0;for(const u of this.effects)if(u.blendMode.blendFunction===Gt.DST)e.attributes|=u.getAttributes()&Nr.DEPTH;else{if((e.attributes&u.getAttributes()&Nr.CONVOLUTION)!==0)throw new Error(`Convolution effects cannot be merged (${u.name})`);MU("e"+a++,u,e)}let i=e.shaderParts.get(Jt.FRAGMENT_HEAD),s=e.shaderParts.get(Jt.FRAGMENT_MAIN_IMAGE),o=e.shaderParts.get(Jt.FRAGMENT_MAIN_UV);const c=/\bblend\b/g;for(const u of e.blendModes.values())i+=u.getShaderCode().replace(c,`blend${u.blendFunction}`)+`
`;(e.attributes&Nr.DEPTH)!==0?(e.readDepth&&(s=`float depth = readDepth(UV);

	`+s),this.needsDepthTexture=this.getDepthTexture()===null):this.needsDepthTexture=!1,e.colorSpace===Cn&&(s+=`color0 = sRGBToLinear(color0);
	`),e.uvTransformation?(o=`vec2 transformedUv = vUv;
`+o,e.defines.set("UV","transformedUv")):e.defines.set("UV","vUv"),e.shaderParts.set(Jt.FRAGMENT_HEAD,i),e.shaderParts.set(Jt.FRAGMENT_MAIN_IMAGE,s),e.shaderParts.set(Jt.FRAGMENT_MAIN_UV,o);for(const[u,d]of e.shaderParts)d!==null&&e.shaderParts.set(u,d.trim().replace(/^#/,`
#`));this.skipRendering=a===0,this.needsSwap=!this.skipRendering,this.fullscreenMaterial.setShaderData(e)}recompile(){this.updateMaterial()}getDepthTexture(){return this.fullscreenMaterial.depthBuffer}setDepthTexture(e,a=Gr){this.fullscreenMaterial.depthBuffer=e,this.fullscreenMaterial.depthPacking=a;for(const i of this.effects)i.setDepthTexture(e,a)}render(e,a,i,s,o){for(const c of this.effects)c.update(e,a,s);if(!this.skipRendering||this.renderToScreen){const c=this.fullscreenMaterial;c.inputBuffer=a.texture,c.time+=s*this.timeScale,e.setRenderTarget(this.renderToScreen?null:i),e.render(this.scene,this.camera)}}setSize(e,a){this.fullscreenMaterial.setSize(e,a);for(const i of this.effects)i.setSize(e,a)}initialize(e,a,i){this.renderer=e;for(const s of this.effects)s.initialize(e,a,i);this.updateMaterial(),i!==void 0&&i!==Ln&&(this.fullscreenMaterial.defines.FRAMEBUFFER_PRECISION_HIGH="1")}dispose(){super.dispose();for(const e of this.effects)e.removeEventListener("change",this.listener),e.dispose()}handleEvent(e){switch(e.type){case"change":this.recompile();break}}},bU=class extends pi{constructor(e,a,{renderTarget:i,resolutionScale:s=1,width:o=li.AUTO_SIZE,height:c=li.AUTO_SIZE,resolutionX:u=o,resolutionY:d=c}={}){super("NormalPass"),this.needsSwap=!1,this.renderPass=new X_(e,a,new Wg);const h=this.renderPass;h.ignoreBackground=!0,h.skipShadowMapUpdate=!0;const g=h.getClearPass();g.overrideClearColor=new xt(7829503),g.overrideClearAlpha=1,this.renderTarget=i,this.renderTarget===void 0&&(this.renderTarget=new xn(1,1,{minFilter:xi,magFilter:xi}),this.renderTarget.texture.name="NormalPass.Target");const _=this.resolution=new li(this,u,d,s);_.addEventListener("change",m=>this.setSize(_.baseWidth,_.baseHeight))}set mainScene(e){this.renderPass.mainScene=e}set mainCamera(e){this.renderPass.mainCamera=e}get texture(){return this.renderTarget.texture}getTexture(){return this.renderTarget.texture}getResolution(){return this.resolution}getResolutionScale(){return this.resolution.scale}setResolutionScale(e){this.resolution.scale=e}render(e,a,i,s,o){const c=this.renderToScreen?null:this.renderTarget;this.renderPass.render(e,c,c)}setSize(e,a){const i=this.resolution;i.setBaseSize(e,a),this.renderTarget.setSize(i.width,i.height)}};function xo(e,a,i){return a in e?Object.defineProperty(e,a,{value:i,enumerable:!0,configurable:!0,writable:!0}):e[a]=i,e}new Xt;new Xt;function W_(e,a){if(!(e instanceof a))throw new TypeError("Cannot call a class as a function")}var ki=function e(a,i,s){var o=this;W_(this,e),xo(this,"dot2",function(c,u){return o.x*c+o.y*u}),xo(this,"dot3",function(c,u,d){return o.x*c+o.y*u+o.z*d}),this.x=a,this.y=i,this.z=s},AU=[new ki(1,1,0),new ki(-1,1,0),new ki(1,-1,0),new ki(-1,-1,0),new ki(1,0,1),new ki(-1,0,1),new ki(1,0,-1),new ki(-1,0,-1),new ki(0,1,1),new ki(0,-1,1),new ki(0,1,-1),new ki(0,-1,-1)],Tv=[151,160,137,91,90,15,131,13,201,95,96,53,194,233,7,225,140,36,103,30,69,142,8,99,37,240,21,10,23,190,6,148,247,120,234,75,0,26,197,62,94,252,219,203,117,35,11,32,57,177,33,88,237,149,56,87,174,20,125,136,171,168,68,175,74,165,71,134,139,48,27,166,77,146,158,231,83,111,229,122,60,211,133,230,220,105,92,41,55,46,245,40,244,102,143,54,65,25,63,161,1,216,80,73,209,76,132,187,208,89,18,169,200,196,135,130,116,188,159,86,164,100,109,198,173,186,3,64,52,217,226,250,124,123,5,202,38,147,118,126,255,82,85,212,207,206,59,227,47,16,58,17,182,189,28,42,223,183,170,213,119,248,152,2,44,154,163,70,221,153,101,155,167,43,172,9,129,22,39,253,19,98,108,110,79,113,224,232,178,185,112,104,218,246,97,228,251,34,242,193,238,210,144,12,191,179,162,241,81,51,145,235,249,14,239,107,49,192,214,31,181,199,106,157,184,84,204,176,115,121,50,45,127,4,150,254,138,236,205,93,222,114,67,29,24,72,243,141,128,195,78,66,215,61,156,180],Mv=new Array(512),yv=new Array(512),RU=function(a){a>0&&a<1&&(a*=65536),a=Math.floor(a),a<256&&(a|=a<<8);for(var i=0;i<256;i++){var s;i&1?s=Tv[i]^a&255:s=Tv[i]^a>>8&255,Mv[i]=Mv[i+256]=s,yv[i]=yv[i+256]=AU[s%12]}};RU(0);function CU(e){if(typeof e=="number")e=Math.abs(e);else if(typeof e=="string"){var a=e;e=0;for(var i=0;i<a.length;i++)e=(e+(i+1)*(a.charCodeAt(i)%96))%2147483647}return e===0&&(e=311),e}function bv(e){var a=CU(e);return function(){var i=a*48271%2147483647;return a=i,i/2147483647}}var UU=function e(a){var i=this;W_(this,e),xo(this,"seed",0),xo(this,"init",function(s){i.seed=s,i.value=bv(s)}),xo(this,"value",bv(this.seed)),this.init(a)};new UU(Math.random());const DU=X.createContext(null),Av=e=>(e.getAttributes()&2)===2,wU=X.memo(X.forwardRef(({children:e,camera:a,scene:i,resolutionScale:s,enabled:o=!0,renderPriority:c=1,autoClear:u=!0,depthBuffer:d,enableNormalPass:h,stencilBuffer:g,multisampling:_=8,frameBufferType:m=Un},E)=>{const{gl:M,scene:R,camera:C,size:S}=tn(),v=i||R,T=a||C,[D,U,L]=X.useMemo(()=>{const P=new f3(M,{depthBuffer:d,stencilBuffer:g,multisampling:_,frameBufferType:m});P.addPass(new X_(v,T));let x=null,y=null;return h&&(y=new bU(v,T),y.enabled=!1,P.addPass(y),s!==void 0&&(x=new dU({normalBuffer:y.texture,resolutionScale:s}),x.enabled=!1,P.addPass(x))),[P,y,x]},[T,M,d,g,_,m,v,h,s]);X.useEffect(()=>D==null?void 0:D.setSize(S.width,S.height),[D,S]),Pn((P,x)=>{if(o){const y=M.autoClear;M.autoClear=u,g&&!u&&M.clearStencil(),D.render(x),M.autoClear=y}},o?c:0);const N=X.useRef(null);X.useLayoutEffect(()=>{var y;const P=[],x=N.current.__r3f;if(x&&D){const B=x.children;for(let Z=0;Z<B.length;Z++){const j=B[Z].object;if(j instanceof wo){const W=[j];if(!Av(j)){let G=null;for(;(G=(y=B[Z+1])==null?void 0:y.object)instanceof wo&&!Av(G);)W.push(G),Z++}const k=new yU(T,...W);P.push(k)}else j instanceof pi&&P.push(j)}for(const Z of P)D==null||D.addPass(Z);U&&(U.enabled=!0),L&&(L.enabled=!0)}return()=>{for(const B of P)D==null||D.removePass(B);U&&(U.enabled=!1),L&&(L.enabled=!1)}},[D,e,T,U,L]),X.useEffect(()=>{const P=M.toneMapping;return M.toneMapping=Li,()=>{M.toneMapping=P}},[M]);const z=X.useMemo(()=>({composer:D,normalPass:U,downSamplingPass:L,resolutionScale:s,camera:T,scene:v}),[D,U,L,s,T,v]);return X.useImperativeHandle(E,()=>D,[D]),F.jsx(DU.Provider,{value:z,children:F.jsx("group",{ref:N,children:e})})}));let NU=0;const Rv=new WeakMap,uh=(e,a)=>function({blendFunction:i=a==null?void 0:a.blendFunction,opacity:s=a==null?void 0:a.opacity,...o}){let c=Rv.get(e);if(!c){const h=`@react-three/postprocessing/${e.name}-${NU++}`;Io({[h]:e}),Rv.set(e,c=h)}const u=tn(h=>h.camera),d=nc.useMemo(()=>[...(a==null?void 0:a.args)??[],...o.args??[{...a,...o}]],[JSON.stringify(o)]);return F.jsx(c,{camera:u,"blendMode-blendFunction":i,"blendMode-opacity-value":s,...o,args:d})},LU=uh(lU,{blendFunction:0}),OU=uh(gU),PU=uh(EU),k_=e=>{const a=Math.random(),i=Math.random(),s=2*Math.PI*a,o=Math.acos(2*i-1),c=Math.cbrt(Math.random())*e,u=Math.sin(o);return new et(c*u*Math.cos(s),c*u*Math.sin(s),c*Math.cos(o))},IU=(e,a,i=0,s=1)=>{const o=Math.random(),c=Math.pow(o,s)*e,u=(1-c/e)*a,d=Math.random()*Math.PI*2,h=Math.sqrt(Math.random())*u;return new et(h*Math.cos(d),c-e/2+i,h*Math.sin(d))},j_=(e,a,i=5)=>{const s=[];for(let c=0;c<=100;c++){const u=c/100,d=u*e-e/2,h=(1-u)*a+.5,g=u*Math.PI*2*i;s.push(new et(Math.cos(g)*h,d,Math.sin(g)*h))}return new Vd(s)},fh=(e,a)=>{const i=new Float32Array(e*3),s=new Float32Array(e*3),o=new Float32Array(e),c=new Float32Array(e*3),u=new xt("#0f4d22"),d=new xt("#4ade80"),h=new xt("#ffd700"),g=new xt("#ff0066"),_=new xt("#ffffff"),m=a==="ornament"?2.5:1.5;for(let E=0;E<e;E++){const M=k_(yn.chaosRadius);i[E*3]=M.x,i[E*3+1]=M.y,i[E*3+2]=M.z;const R=IU(yn.treeHeight,yn.treeRadius,0,m);if(a==="ornament"){const v=Math.sqrt(R.x*R.x+R.z*R.z);if(v>.1){const L=(1-(R.y+yn.treeHeight/2)/yn.treeHeight)*yn.treeRadius/v*.95;R.x*=L,R.z*=L}}s[E*3]=R.x,s[E*3+1]=R.y,s[E*3+2]=R.z;let C=Math.random();if(a==="ornament"){const T=(R.y+yn.treeHeight/2)/yn.treeHeight;C*=1-T*.6}o[E]=C;const S=new xt;if(a==="foliage")if(Math.random()>.95){const T=Math.random();T<.33?S.copy(h):T<.66?S.copy(g):S.copy(_)}else S.lerpColors(u,d,Math.random());else S.lerpColors(h,g,Math.random()>.6?1:0);c[E*3]=S.r,c[E*3+1]=S.g,c[E*3+2]=S.b}return{chaosPositions:i,targetPositions:s,scales:o,colors:c}},BU=mc({uTime:0,uProgress:0,uPixelRatio:1,uSize:8,uBoost:0},`
    uniform float uTime;
    uniform float uProgress;
    uniform float uPixelRatio;
    uniform float uSize;
    uniform float uBoost;

    attribute vec3 aTargetPosition;
    attribute float aScale;
    attribute vec3 aColor;

    varying vec3 vColor;
    varying float vAlpha;

    // Easing function
    float easeInOutCubic(float x) {
      return x < 0.5 ? 4.0 * x * x * x : 1.0 - pow(-2.0 * x + 2.0, 3.0) / 2.0;
    }

    void main() {
      // Mix color with white/gold based on Boost
      vec3 boostColor = vec3(1.0, 1.0, 0.8); // Golden white
      vColor = mix(aColor, boostColor, uBoost * 0.8);

      float t = easeInOutCubic(uProgress);

      // Basic position mix
      vec3 pos = mix(position, aTargetPosition, t);

      // --- Floating / Breathing Animation ---
      float floatY = sin(uTime * 1.0 + pos.x * 0.5) * 0.15;
      float driftX = cos(uTime * 0.8 + pos.y * 0.5) * 0.05;
      float driftZ = sin(uTime * 0.7 + pos.y * 0.5) * 0.05;

      pos.y += floatY * t;
      pos.x += driftX * t;
      pos.z += driftZ * t;

      // Expansion on Boost (Shockwave effect)
      vec3 dir = normalize(pos);
      pos += dir * uBoost * 0.5;

      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mvPosition;

      float scatterScale = mix(4.0, 1.0, t);
      float breath = 1.0 + 0.3 * sin(uTime * 3.0 + pos.y * 2.0 + pos.x);

      // Size increase on Boost
      float boostScale = 1.0 + uBoost * 2.0;

      gl_PointSize = uSize * aScale * breath * scatterScale * boostScale * uPixelRatio * (20.0 / -mvPosition.z);

      float seed = dot(aTargetPosition, vec3(12.9898, 78.233, 151.7182));
      float blink = sin(uTime * 4.0 + seed);
      float twinkleAlpha = 0.3 + 0.7 * (0.5 + 0.5 * blink);

      // Boost makes everything solid
      vAlpha = mix(mix(twinkleAlpha, 1.0, t), 1.0, uBoost);
    }
  `,`
    varying vec3 vColor;
    varying float vAlpha;

    void main() {
      vec2 uv = gl_PointCoord.xy - 0.5;
      float r = length(uv);
      if (r > 0.5) discard;

      float glow = 1.0 - (r * 2.0);
      glow = pow(glow, 2.0);

      gl_FragColor = vec4(vColor, vAlpha * glow);
    }
  `),FU=mc({uTime:0,uColor:new xt("#ffd700")},`
    uniform float uTime;
    varying float vAngle;

    void main() {
      vec3 pos = position;

      // Rotate the rings slowly
      float angle = uTime * 0.2;
      float c = cos(angle);
      float s = sin(angle);

      // Rotate around Y
      float x = pos.x * c - pos.z * s;
      float z = pos.x * s + pos.z * c;
      pos.x = x;
      pos.z = z;

      // Gentle wave
      pos.y += sin(pos.x * 0.5 + uTime) * 0.1;

      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mvPosition;
      gl_PointSize = 3.0 * (15.0 / -mvPosition.z);

      vAngle = atan(pos.x, pos.z);
    }
  `,`
    uniform vec3 uColor;
    void main() {
      float r = length(gl_PointCoord.xy - 0.5);
      if (r > 0.5) discard;

      // Simple gold particle
      float glow = 1.0 - (r * 2.0);
      gl_FragColor = vec4(uColor, glow);
    }
  `),HU=mc({uTime:0,uVisibleProgress:0,uOpacityMultiplier:1,uColor:new xt("#fcd34d")},`
    uniform float uTime;
    uniform float uVisibleProgress;
    uniform float uOpacityMultiplier;
    attribute float aProgress; // 0..1 along curve
    attribute float aScale;

    varying float vAlpha;

    void main() {
      vec3 pos = position;

      // Gentle floating logic
      pos.y += sin(uTime * 2.0 + aProgress * 10.0) * 0.1;

      vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
      gl_Position = projectionMatrix * mvPosition;

      // Size attenuation
      // INCREASED BASE SIZE (was 4.0 -> 8.0) for thicker look
      gl_PointSize = (8.0 * aScale + 4.0) * (20.0 / -mvPosition.z);

      // Visibility Logic: progressive reveal
      // If point's progress is greater than visible progress, alpha is 0
      // Use smoothstep for soft leading edge
      float visible = smoothstep(aProgress + 0.05, aProgress, uVisibleProgress);

      // Twinkle
      float twinkle = 0.5 + 0.5 * sin(uTime * 5.0 + aProgress * 20.0);

      vAlpha = visible * twinkle * uOpacityMultiplier;
    }
  `,`
    uniform vec3 uColor;
    varying float vAlpha;

    void main() {
      if (vAlpha < 0.01) discard;

      vec2 uv = gl_PointCoord.xy - 0.5;
      float r = length(uv);
      if (r > 0.5) discard;

      // Soft particle
      float glow = 1.0 - (r * 2.0);
      glow = pow(glow, 1.5);

      gl_FragColor = vec4(uColor, vAlpha * glow);
    }
  `),zU=mc({uTime:0,uColorCore:new xt("#ff1493"),uColorGlow:new xt("#ff7f50")},`
    uniform float uTime;
    attribute float aSize;
    attribute float aOffset;

    varying float vAlpha;
    varying vec3 vColor;

    void main() {
       vec3 pos = position;

       // Jitter position for "Energy Ball" feel
       pos.x += sin(uTime * 10.0 + aOffset) * 0.05;
       pos.y += cos(uTime * 8.0 + aOffset) * 0.05;
       pos.z += sin(uTime * 9.0 + aOffset) * 0.05;

       vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
       gl_Position = projectionMatrix * mvPosition;

       // Size attenuation
       gl_PointSize = aSize * (30.0 / -mvPosition.z);

       vAlpha = 1.0;
    }
  `,`
    uniform vec3 uColorCore;
    uniform vec3 uColorGlow;

    varying float vAlpha;

    void main() {
        vec2 uv = gl_PointCoord.xy - 0.5;
        float r = length(uv);
        if (r > 0.5) discard;

        // Soft Glow
        float glow = 1.0 - (r * 2.0);
        glow = pow(glow, 1.5);

        // Color mix based on radius
        // Center is Pink, Edge is Coral -> White
        vec3 c = mix(uColorGlow, uColorCore, 1.0 - r * 2.0);

        // Add white hot center
        if (r < 0.1) c += 0.5;

        gl_FragColor = vec4(c, glow);
    }
  `);Io({FoliageMaterial:BU,RibbonParticleMaterial:HU,RingMaterial:FU,WishParticleMaterial:zU});const GU=()=>{const e=X.useRef(null),a=X.useRef(null),i=Ot(h=>h.morphProgress),s=Ot(h=>h.lastAbsorptionTime),{chaosPositions:o,targetPositions:c,scales:u,colors:d}=X.useMemo(()=>fh(yn.foliageCount,"foliage"),[]);return Pn(h=>{if(a.current){a.current.uniforms.uTime.value=h.clock.elapsedTime,a.current.uniforms.uProgress.value=i,a.current.uniforms.uPixelRatio.value=h.viewport.dpr,h.clock.elapsedTime-s;const g=Date.now()/1e3-s;let _=0;g>=0&&g<1.5&&(_=Math.max(0,1-g/1.5),_=Math.pow(_,2)),a.current.uniforms.uBoost.value=_}}),F.jsxs("points",{ref:e,children:[F.jsxs("bufferGeometry",{children:[F.jsx("bufferAttribute",{attach:"attributes-position",count:o.length/3,array:o,itemSize:3}),F.jsx("bufferAttribute",{attach:"attributes-aTargetPosition",count:c.length/3,array:c,itemSize:3}),F.jsx("bufferAttribute",{attach:"attributes-aScale",count:u.length,array:u,itemSize:1}),F.jsx("bufferAttribute",{attach:"attributes-aColor",count:d.length/3,array:d,itemSize:3})]}),F.jsx("foliageMaterial",{ref:a,transparent:!0,depthWrite:!1,blending:Zi,uSize:6})]})},fo=new kg,VU=()=>{const e=X.useRef(null),a=Ot(d=>d.morphProgress),{chaosPositions:i,targetPositions:s,colors:o,scales:c}=X.useMemo(()=>fh(yn.ornamentCount,"ornament"),[]),u=d=>d<.5?4*d*d*d:1-Math.pow(-2*d+2,3)/2;return Pn(({clock:d})=>{if(!e.current)return;const h=u(a),g=d.elapsedTime;for(let _=0;_<yn.ornamentCount;_++){const m=_*3,E=i[m],M=i[m+1],R=i[m+2],C=s[m],S=s[m+1],v=s[m+2];fo.position.set(ln.lerp(E,C,h),ln.lerp(M,S,h),ln.lerp(R,v,h)),a<.5&&(fo.position.y+=Math.sin(g+_)*.02);const T=c[_]*(.5+.5*h);fo.scale.set(T,T,T),fo.updateMatrix(),e.current.setMatrixAt(_,fo.matrix)}e.current.instanceMatrix.needsUpdate=!0}),F.jsxs("instancedMesh",{ref:e,args:[void 0,void 0,yn.ornamentCount],castShadow:!0,receiveShadow:!0,children:[F.jsx("sphereGeometry",{args:[.3,16,16]}),F.jsx("meshStandardMaterial",{color:"#ffd700",roughness:.1,metalness:.9,emissive:"#ffaa00",emissiveIntensity:.2})]})};function gf(e,a=!1){const i=e[0].index!==null,s=new Set(Object.keys(e[0].attributes)),o=new Set(Object.keys(e[0].morphAttributes)),c={},u={},d=e[0].morphTargetsRelative,h=new zr;let g=0;for(let _=0;_<e.length;++_){const m=e[_];let E=0;if(i!==(m.index!==null))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+_+". All geometries must have compatible attributes; make sure index attribute exists among all geometries, or in none of them."),null;for(const M in m.attributes){if(!s.has(M))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+_+'. All geometries must have compatible attributes; make sure "'+M+'" attribute exists among all geometries, or in none of them.'),null;c[M]===void 0&&(c[M]=[]),c[M].push(m.attributes[M]),E++}if(E!==s.size)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+_+". Make sure all geometries have the same number of attributes."),null;if(d!==m.morphTargetsRelative)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+_+". .morphTargetsRelative must be consistent throughout all geometries."),null;for(const M in m.morphAttributes){if(!o.has(M))return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+_+".  .morphAttributes must be consistent throughout all geometries."),null;u[M]===void 0&&(u[M]=[]),u[M].push(m.morphAttributes[M])}if(a){let M;if(i)M=m.index.count;else if(m.attributes.position!==void 0)M=m.attributes.position.count;else return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed with geometry at index "+_+". The geometry must have either an index or a position attribute"),null;h.addGroup(g,M,_),g+=M}}if(i){let _=0;const m=[];for(let E=0;E<e.length;++E){const M=e[E].index;for(let R=0;R<M.count;++R)m.push(M.getX(R)+_);_+=e[E].attributes.position.count}h.setIndex(m)}for(const _ in c){const m=Cv(c[_]);if(!m)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+_+" attribute."),null;h.setAttribute(_,m)}for(const _ in u){const m=u[_][0].length;if(m===0)break;h.morphAttributes=h.morphAttributes||{},h.morphAttributes[_]=[];for(let E=0;E<m;++E){const M=[];for(let C=0;C<u[_].length;++C)M.push(u[_][C][E]);const R=Cv(M);if(!R)return console.error("THREE.BufferGeometryUtils: .mergeGeometries() failed while trying to merge the "+_+" morphAttribute."),null;h.morphAttributes[_].push(R)}}return h}function Cv(e){let a,i,s,o=-1,c=0;for(let g=0;g<e.length;++g){const _=e[g];if(a===void 0&&(a=_.array.constructor),a!==_.array.constructor)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.array must be of consistent array types across matching attributes."),null;if(i===void 0&&(i=_.itemSize),i!==_.itemSize)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.itemSize must be consistent across matching attributes."),null;if(s===void 0&&(s=_.normalized),s!==_.normalized)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.normalized must be consistent across matching attributes."),null;if(o===-1&&(o=_.gpuType),o!==_.gpuType)return console.error("THREE.BufferGeometryUtils: .mergeAttributes() failed. BufferAttribute.gpuType must be consistent across matching attributes."),null;c+=_.count*i}const u=new a(c),d=new wa(u,i,s);let h=0;for(let g=0;g<e.length;++g){const _=e[g];if(_.isInterleavedBufferAttribute){const m=h/i;for(let E=0,M=_.count;E<M;E++)for(let R=0;R<i;R++){const C=_.getComponent(E,R);d.setComponent(E+m,R,C)}}else u.set(_.array,h);h+=_.count*i}return o!==void 0&&(d.gpuType=o),d}const _f=[{resting:[-1.8,-1.5,2.9],scattered:[-1.2,.35,1.4],color:"#bb233a"},{resting:[1.4,1.4,2.05],scattered:[1.15,.8,1.65],color:"#1f538e"},{resting:[2.15,-3.2,2.85],scattered:[2.2,-.6,1.5],color:"#15803d"},{resting:[-2.6,-4.4,2.65],scattered:[-2.4,-1.1,1.45],color:"#d97706"}],No=["wish","love","jack","wish","candy","bless","wish","snowman","wish","bell","love","wish","star","bless","pine","wish","wreath"],Uv=22,Dv=Hv.map(e=>`/christmas-tree/static/examples/${e}`),_d=58,Y_=8,wv=7;function XU(e,a){let i=0;for(let s=0;s<e;s++)No[s%No.length]===a&&i++;return i}const Nv=[[`圣诞只想要两样：
一场雪，和你。`,`My Christmas list is short:
a little snow, and you beside me.`],[`可可煮了两杯。
另一杯，你愿意来喝吗？`,`I made two mugs of cocoa.
Want to come over for yours?`],[`有件事想赶在铃响前告诉你：
我喜欢你。`,`Before the bells ring, there is something I want to say:
I like you.`],[`明年的第一场雪，
也给我留个你身边的位置吧。`,"When the first snow falls next year, save me a place beside you."],[`冬天的风有点冷，
但想到你的时候，口袋里就像揣了暖炉。`,"The winter wind is chilly, yet thinking of you feels like a pocket warmer."],[`如果圣诞老人问我想要什么，
我会把你的名字写满整张纸。`,"If Santa asks what I want, I will fill the whole page with your name."],[`树上的彩灯一闪一闪，
像我每次见到你时藏不住的心跳。`,"The fairy lights blink just like my heart whenever I see you."],[`今晚的月色和雪都很温柔，
但都不及你抬头笑的那一下。`,"Tonight the moon and snow are gentle, yet nothing beats your smile."],[`想和你一起从这棵圣诞树下，
慢慢走到下一个春天。`,"I want to walk from beneath this Christmas tree all the way into spring with you."],[`把围巾分你一半，
剩下的冷风就都吹不到我们啦。`,"Take half of my scarf so the winter breeze cannot reach either of us."]],Lv=[[`今晚不急着赶路。
把手烤暖，再去看雪。`,`No hurry tonight.
Warm your hands before you go out into the snow.`],[`给你留了一块姜饼。
缺的那个角，是驯鹿先尝了。`,`I saved you a gingerbread cookie.
The reindeer got to one corner first.`],[`铃铛响三声的时候，
把今年的不开心全都放走吧。`,"When the bell rings three times, let every worry from this year drift away."],[`松针上落了一层细雪，
明天出门记得踩出最好看的脚印。`,"Fine snow dusted the pine needles—leave the prettiest footprints tomorrow."],[`壁炉里的柴火噼啪作响，
替你守着一整夜的好梦。`,"Crackling logs in the hearth are keeping watch over your dreams tonight."],[`驯鹿车队刚刚飞过屋顶，
把一大把星光撒进了你的窗台。`,"The reindeer sleigh just crossed the roof and scattered starlight on your sill."],[`这一年辛苦啦，
今晚只管拆礼物、听歌、吃甜点。`,"You worked hard this year—tonight is just for gifts, songs, and sweets."],[`热红酒和肉桂的香气飘过来了，
愿你被稳稳接住、被好好偏爱。`,"Cinnamon and mulled spice fill the air—may you feel held and cherished."],[`把这封信折好放进口袋，
降温的日子里也能翻出一点暖意。`,"Fold this note into your pocket for a spark of warmth on frosty days."],[`祝你在这个冬天，
遇见意料之外的惊喜和久违的轻松。`,"May this winter bring unexpected delights and a long-awaited exhale."],[`邮差猫头鹰飞过三片雪林，
只为把这句“平安喜乐”准时送到你手里。`,"A postman owl crossed three snowy woods to deliver peace and joy on time."],[`如果今晚窗外没有下雪，
就把树上这些亮晶晶的雪花算作你的。`,"If no snow falls outside tonight, count every sparkling flake on this tree as yours."],[`刚出炉的苹果派还冒着热气，
记得先许个愿再切第一块。`,"Fresh apple pie is still steaming—make a wish before cutting the first slice."],[`冬天之所以迷人，
是因为所有微小的光都显得格外明亮。`,"Winter is magical because every tiny light shines twice as bright."],["你的名字被悄悄写在了今年的好运名单最前面。","Your name was quietly written at the very top of this year’s good-luck list."],[`别担心还没完成的计划，
圣诞夜允许一切暂停，只负责开心。`,"Forget unfinished plans—Christmas Eve pauses everything except joy."],[`北极星今晚格外亮，
听说它正在给认真生活的人发徽章。`,"The North Star is extra bright tonight, handing out badges to those who tried their best."],[`热牛奶上浮着一颗棉花糖，
甜度刚刚好，就像你值得拥有的日子。`,"A marshmallow floats on warm milk—just the right sweetness for your days ahead."],[`雪橇铃声经过街角时，
掉下来一颗专门属于你的许愿星。`,"As sleigh bells passed the corner, a wishing star dropped just for you."],[`把毛绒袜子挂好吧，
里面装不下太多东西，但一定装得下好消息。`,"Hang up a cozy stocking—it may be small, yet it always holds good news."],[`感谢你今年没有放弃自己，
哪怕走得慢一点，也已经走出很远了。`,"Thank you for not giving up this year—even slow steps have carried you far."],[`圣诞老人的地图上，
你所在的那盏灯被标成了最温暖的金色。`,"On Santa’s map, the lamp beside you is marked in the warmest gold."],[`窗玻璃起雾的时候，
画一颗小星星，明天醒来好运会顺着星光进来。`,"Draw a tiny star on the frosted window; tomorrow luck will follow its glow inside."],[`这一封从松林深处寄来：
愿你的冬天有风也有遮挡，有雪也有暖炉。`,"Sent from deep in the pine woods: may your winter have shelter from wind and a warm hearth."],[`烤栗子摊的阿姨多塞了两颗进纸袋，
就像生活偶尔藏起来的温柔彩蛋。`,"Two extra roasted chestnuts in the bag—just like life’s hidden gentle surprises."],[`今晚的音乐盒会一直转，
转走疲惫，转来一整年的好睡眠。`,"Tonight’s music box keeps turning—spinning away fatigue and bringing restful nights."],[`别忘了给自己买一份小礼物，
你也是今年最值得被犒劳的人。`,"Don’t forget a small gift for yourself—you deserve celebrating this year too."],[`雪人戴上了新围巾，
拜托我转告你：明天出门也要笑一笑。`,"The snowman put on a new scarf and asked me to remind you to smile tomorrow."],[`所有看似绕远的路，
说不定都在把你带向更美的圣诞集市。`,"Every detour might just be leading you toward an even prettier Christmas market."],[`茶壶噗噗冒白气，
愿你心里那点小烦恼也跟着散成云朵。`,"As the kettle puffs steam, may every tiny worry drift away like a cloud."],[`这封信没有署名，
因为全世界的冬日善意都在替它落款。`,"This letter is unsigned because all the kindness of winter signs it together."],[`树顶的星星晃了一下，
是在向刚刚点开这只礼盒的你打招呼。`,"The star atop the tree just winked to say hello to you for opening this box."],[`把今年最喜欢的一个瞬间收藏起来，
它会在明年的冬天继续发光。`,"Tuck away your favorite moment from this year—it will glow again next winter."],[`愿你新的一年不必总是坚强，
也能理直气壮地被偏爱、被照顾。`,"Next year, may you not always have to be strong, and feel freely cared for."],[`平安夜的晚风很轻，
替你把所有心愿都吹到了星星听得见的地方。`,"The Christmas Eve breeze is gentle, carrying your wishes right up to the stars."],[`拆到这里辛苦啦！
最后再塞给你一张“全年万事胜意”兑换券。`,"Thanks for unwrapping all the way here—here is a voucher for a wonderful year ahead."]],Ov=[[`圣诞快乐！
愿你被温柔、好运与爱意紧紧包围。`,`Merry Christmas!
May warmth, good fortune, and love wrap tightly around you.`],[`愿新的一年：
所求皆如愿，所行化坦途。`,`For the year ahead:
may your wishes come true and every road stay smooth.`],[`星光落满树梢，
祝你日子常甜，眼里总有光。`,"Starlight crowns the branches—may your days stay sweet and bright."],[`把一整年的幸运打包进这只礼盒，
签收即生效。`,"A full year of luck is packed inside this box—activated upon opening."],[`愿你平安喜乐，
哪怕在最冷的夜里也有热茶与明灯。`,"Wishing you peace and joy, with warm tea and bright lamps on the coldest nights."],[`圣诞钟声敲响，
愿所有等待都有回应，所有奔赴都不落空。`,"As Christmas bells chime, may every hope find its answer."],[`送你一束冬日暖阳，
照亮接下来每一个平凡又闪亮的日子。`,"Sending a beam of winter sun for every ordinary, shining day to come."],[`愿你永远保有拆礼盒时的雀跃，
和对明天的好奇心。`,"May you always keep the spark of unwrapping a gift and wonder for tomorrow."],[`这一页写满祝福：
健康、自在、丰盛、常乐。`,"This card is filled with wishes: health, freedom, abundance, and joy."],[`圣诞快乐！
愿此刻的雪花，替我捎去最真诚的问候。`,`Merry Christmas!
May tonight’s snowflakes carry my warmest greetings to you.`]];function WU(){const e=(C,S,v,T,D,U)=>new oc(C,S,v).translate(T,D,U),a=gf([e(.6,.5,.024,0,.25,.288),e(.6,.5,.024,0,.25,-.288),e(.024,.5,.552,-.288,.25,0),e(.024,.5,.552,.288,.25,0),e(.552,.025,.552,0,.0125,0)]),i=gf(Array.from({length:4},(C,S)=>new Ds(.12,.5).translate(0,.25,.301).rotateY(S*Math.PI/2))),s=e(.65,.15,.65,0,.075,.3),o=gf([e(.67,.155,.12,0,.075,.3),e(.12,.157,.67,0,.075,.3)]),c=new jd;for(let C=0;C<10;C++){const S=Math.PI/2+C*Math.PI/5,v=C%2?.115:.235;C?c.lineTo(v*Math.cos(S),v*Math.sin(S)):c.moveTo(0,v)}c.closePath();const u=new Wd(c,{depth:.075,bevelSize:.015,bevelThickness:.016,bevelSegments:2}).center(),d=C=>new Vd(C.map(([S,v,T])=>new et(S,v,T))),h=new Il(d([[-.09,0,0],[-.09,.2,0],[-.09,.35,0],[-.06,.425,0],[.015,.451,0],[.09,.415,0],[.103,.337,0]]),80,.04,16,!1),g=h.getAttribute("uv"),_=new Float32Array(g.count*3),m=new xt("#be233c"),E=new xt("#fff4d9");for(let C=0;C<g.count;C++)((g.getX(C)*5.4+g.getY(C))%1<.34?m:E).toArray(_,C*3);h.setAttribute("color",new wa(_,3));const M=new Il(d(Array.from({length:73},(C,S)=>{const v=S/72*Math.PI*9;return[.068*Math.cos(v),S/72*.59,.068*Math.sin(v)]})),96,.013,8,!1),R=new Il(d([[-.061,.07,.125],[-.032,.047,.134],[0,.042,.138],[.034,.05,.134],[.058,.07,.125]]),14,.009,6,!1);return{shell:a,bands:i,lid:s,lidBands:o,star:u,cane:h,spring:M,smile:R}}function kU({parts:e}){return F.jsxs(F.Fragment,{children:[F.jsxs("mesh",{position:[0,.012,0],children:[F.jsx("cylinderGeometry",{args:[.112,.064,.064,10]}),F.jsx("meshStandardMaterial",{color:"#148477"})]}),F.jsxs("mesh",{position:[0,.107,0],scale:[1,.97,.91],children:[F.jsx("sphereGeometry",{args:[.146,20,16]}),F.jsx("meshStandardMaterial",{color:"#ffe0ad",roughness:.68})]}),[-1,1].map(a=>F.jsxs("group",{children:[F.jsxs("mesh",{position:[a*.136,.115,0],children:[F.jsx("sphereGeometry",{args:[.048,12,10]}),F.jsx("meshStandardMaterial",{color:"#a53032"})]}),F.jsxs("mesh",{position:[a*.053,.142,.12],children:[F.jsx("sphereGeometry",{args:[.016,10,8]}),F.jsx("meshBasicMaterial",{color:"#302532"})]}),F.jsxs("mesh",{position:[a*.09,.085,.096],scale:[1,.72,.4],children:[F.jsx("sphereGeometry",{args:[.027,10,8]}),F.jsx("meshBasicMaterial",{color:"#f39482"})]})]},a)),F.jsxs("mesh",{position:[0,.104,.144],children:[F.jsx("sphereGeometry",{args:[.043,16,12]}),F.jsx("meshStandardMaterial",{color:"#d23230",roughness:.28})]}),F.jsx("mesh",{geometry:e.smile,children:F.jsx("meshBasicMaterial",{color:"#903a3a"})}),F.jsxs("group",{position:[-.018,.221,0],rotation:[0,0,.24],children:[F.jsxs("mesh",{position:[0,.094,0],children:[F.jsx("coneGeometry",{args:[.11,.21,14]}),F.jsx("meshStandardMaterial",{color:"#b92a42"})]}),F.jsxs("mesh",{position:[0,.012,0],children:[F.jsx("cylinderGeometry",{args:[.107,.117,.027,16]}),F.jsx("meshStandardMaterial",{color:"#eabb54"})]}),F.jsxs("mesh",{position:[0,.207,0],children:[F.jsx("sphereGeometry",{args:[.035,12,8]}),F.jsx("meshStandardMaterial",{color:"#ffcf71"})]})]})]})}function jU({kind:e,parts:a}){return e==="candy"?F.jsx("mesh",{geometry:a.cane,rotation:[0,0,-.16],children:F.jsx("meshStandardMaterial",{vertexColors:!0,roughness:.32})}):e==="star"?F.jsx("mesh",{geometry:a.star,position:[0,.19,0],children:F.jsx("meshStandardMaterial",{color:"#ffcb60",metalness:.38,roughness:.28,emissive:"#a64a08",emissiveIntensity:.3})}):e==="snowman"?F.jsxs(F.Fragment,{children:[F.jsxs("mesh",{position:[0,.13,0],children:[F.jsx("sphereGeometry",{args:[.145,16,14]}),F.jsx("meshStandardMaterial",{color:"#f8fafc",roughness:.55})]}),F.jsxs("mesh",{position:[0,.32,0],children:[F.jsx("sphereGeometry",{args:[.102,16,14]}),F.jsx("meshStandardMaterial",{color:"#ffffff",roughness:.5})]}),F.jsxs("mesh",{position:[0,.235,0],children:[F.jsx("torusGeometry",{args:[.095,.024,10,18]}),F.jsx("meshStandardMaterial",{color:"#c82333",roughness:.5})]}),F.jsxs("mesh",{position:[.06,.185,.085],rotation:[.2,0,-.35],children:[F.jsx("boxGeometry",{args:[.035,.11,.02]}),F.jsx("meshStandardMaterial",{color:"#c82333",roughness:.5})]}),F.jsxs("mesh",{position:[0,.32,.115],rotation:[Math.PI/2,0,0],children:[F.jsx("coneGeometry",{args:[.022,.085,10]}),F.jsx("meshStandardMaterial",{color:"#f97316",roughness:.45})]}),[-1,1].map(i=>F.jsxs("mesh",{position:[i*.036,.345,.088],children:[F.jsx("sphereGeometry",{args:[.013,8,8]}),F.jsx("meshBasicMaterial",{color:"#1f2937"})]},i)),F.jsxs("mesh",{position:[0,.415,0],children:[F.jsx("cylinderGeometry",{args:[.095,.095,.018,16]}),F.jsx("meshStandardMaterial",{color:"#1f2937",roughness:.6})]}),F.jsxs("mesh",{position:[0,.475,0],children:[F.jsx("cylinderGeometry",{args:[.065,.068,.11,16]}),F.jsx("meshStandardMaterial",{color:"#1f2937",roughness:.6})]}),F.jsxs("mesh",{position:[0,.432,0],children:[F.jsx("cylinderGeometry",{args:[.069,.069,.02,16]}),F.jsx("meshStandardMaterial",{color:"#d97706",roughness:.4})]})]}):e==="bell"?F.jsxs(F.Fragment,{children:[F.jsxs("mesh",{position:[0,.22,0],children:[F.jsx("coneGeometry",{args:[.165,.28,20,1,!0]}),F.jsx("meshStandardMaterial",{color:"#f5b83d",metalness:.72,roughness:.24,side:ei})]}),F.jsxs("mesh",{position:[0,.085,0],children:[F.jsx("torusGeometry",{args:[.165,.02,10,24]}),F.jsx("meshStandardMaterial",{color:"#f8cc63",metalness:.72,roughness:.24})]}),F.jsxs("mesh",{position:[0,.065,0],children:[F.jsx("sphereGeometry",{args:[.045,12,10]}),F.jsx("meshStandardMaterial",{color:"#b45309",metalness:.6,roughness:.3})]}),F.jsxs("mesh",{position:[0,.37,0],children:[F.jsx("torusGeometry",{args:[.04,.012,8,16]}),F.jsx("meshStandardMaterial",{color:"#f8cc63",metalness:.72,roughness:.24})]}),[-1,1].map(i=>F.jsxs("mesh",{position:[i*.075,.35,.04],rotation:[0,0,i*.45],scale:[1.3,.7,.5],children:[F.jsx("sphereGeometry",{args:[.045,10,8]}),F.jsx("meshStandardMaterial",{color:"#c82333",roughness:.4})]},i))]}):e==="wreath"?F.jsxs(F.Fragment,{children:[F.jsxs("mesh",{position:[0,.23,0],children:[F.jsx("torusGeometry",{args:[.165,.055,12,24]}),F.jsx("meshStandardMaterial",{color:"#166534",roughness:.6})]}),[0,1,2,3,4,5].map(i=>{const s=i*Math.PI/3;return F.jsxs("mesh",{position:[Math.cos(s)*.165,.23+Math.sin(s)*.165,.052],children:[F.jsx("sphereGeometry",{args:[.024,10,8]}),F.jsx("meshStandardMaterial",{color:"#dc2626",roughness:.3})]},i)}),[-1,1].map(i=>F.jsxs("mesh",{position:[i*.055,.06,.055],rotation:[0,0,i*.4],scale:[1.2,.65,.5],children:[F.jsx("sphereGeometry",{args:[.04,10,8]}),F.jsx("meshStandardMaterial",{color:"#eab308",metalness:.4,roughness:.35})]},i))]}):F.jsxs(F.Fragment,{children:[F.jsxs("mesh",{position:[0,.06,0],children:[F.jsx("cylinderGeometry",{args:[.045,.054,.12,8]}),F.jsx("meshStandardMaterial",{color:"#b57343"})]}),[0,1,2].map(i=>F.jsxs("mesh",{position:[0,.18+.095*i,0],rotation:[0,i*.44,0],children:[F.jsx("coneGeometry",{args:[.18-.039*i,.225-.018*i,9]}),F.jsx("meshStandardMaterial",{color:["#146954","#248268","#43a082"][i],flatShading:!0})]},i)),F.jsx("mesh",{geometry:a.star,position:[0,.485,0],scale:.27,children:F.jsx("meshStandardMaterial",{color:"#ffd066"})})]})}function YU({url:e}){const a=Uo(e),i=X.useMemo(()=>{const d=a.clone();return d.repeat.set(1,1),d.offset.set(0,0),d.colorSpace=Cn,d},[a]);X.useEffect(()=>()=>i.dispose(),[i]);const s=a.image,o=s.naturalWidth/s.naturalHeight,c=Math.min(.55,.48*o),u=c/o;return F.jsxs("group",{name:"gift-photo",rotation:[-.09,0,-.09],position:[0,u/2-.13,0],children:[F.jsxs("mesh",{children:[F.jsx("boxGeometry",{args:[c+.044,u+.078,.012]}),F.jsx("meshBasicMaterial",{color:"#fff5df",toneMapped:!1})]}),F.jsxs("mesh",{name:"photo-print",position:[0,.018,.007],children:[F.jsx("planeGeometry",{args:[c,u]}),F.jsx("meshBasicMaterial",{map:i,toneMapped:!1})]})]})}function qU({letter:e,paper:a,onClose:i}){const s=Ot(_=>_.language==="zh"),o=e.kind==="love"?s?"圣诞悄悄话":"A Christmas crush":e.kind==="bless"?s?"圣诞祝福卡":"Holiday blessing":e.kind==="wish"?s?"你在树上许的愿望":"Your wish from the tree":s?"圣诞来信":"Christmas post",c=e.kind==="love"?"#ab4350":e.kind==="bless"?"#b88224":"#377667",u=e.kind==="love"?"#92394b":e.kind==="bless"?"#8f6215":"#326459",d=e.kind==="love"?"♥":e.kind==="bless"?"★":"✦",h=X.useMemo(()=>new et,[]),g=Ot(_=>e.kind==="wish"?_.wishCards.find(m=>m.id===e.id):void 0);return e.kind==="wish"&&!g?null:F.jsx(y_,{position:[0,.76,.03],zIndexRange:[6,6],style:{pointerEvents:"none"},calculatePosition:(_,m,E)=>{var C,S;if(_.getWorldPosition(h),h.distanceTo(m.position)>_d+12)return[-3e3,-3e3];if(h.project(m),Math.abs(h.x)>1||Math.abs(h.y)>1||Math.abs(h.z)>1)return[-3e3,-3e3];const M=((C=a.current)==null?void 0:C.offsetWidth)??204,R=((S=a.current)==null?void 0:S.offsetHeight)??130;return[ln.clamp((1+h.x)*E.width/2-M/2,10,E.width-M-10),ln.clamp((1-h.y)*E.height/2-R,12,E.height-R-12)]},children:F.jsxs("article",{ref:a,"aria-label":o,className:"relative rounded-sm px-4 pt-2.5 pb-2.5 shadow-lg",style:{width:"min(216px, 70vw)",pointerEvents:"auto",transform:"rotate(-2deg)",transformOrigin:"50% 100%",color:"#473b32",background:"linear-gradient(130deg,#fff8e4,#f4e7cc)",borderTop:"3px solid "+c},children:[F.jsxs("header",{className:"flex items-center justify-between gap-2",style:{fontSize:11,letterSpacing:".09em",color:u},children:[F.jsxs("span",{className:"flex items-center gap-1",children:[F.jsx("span",{children:o}),F.jsx("span",{"aria-hidden":"true",children:d})]}),F.jsx("button",{type:"button","aria-label":s?"收起信纸":"Close letter",onPointerDown:_=>_.stopPropagation(),onClick:_=>{_.stopPropagation(),i()},className:"w-6 h-6 -mr-1.5 -mt-0.5 rounded-full flex items-center justify-center text-sm leading-none hover:bg-black/10 active:scale-90 transition-transform",style:{color:u},children:"×"})]}),F.jsx("div",{className:"wish-ink",tabIndex:0,"aria-label":o,onWheel:_=>{_.currentTarget.scrollHeight>_.currentTarget.clientHeight&&_.stopPropagation()},onPointerDown:_=>{_.currentTarget.scrollHeight>_.currentTarget.clientHeight&&_.stopPropagation()},style:{visibility:"visible",opacity:1,maxHeight:"min(26dvh, 152px)",marginTop:6,whiteSpace:"pre-wrap",overflowWrap:"anywhere",fontSize:18,lineHeight:1.5},children:e.kind==="wish"?g==null?void 0:g.text:s?e.zh:e.en})]})})}function ZU({index:e,color:a,parts:i,tap:s,steadyLetter:o,photoUrl:c,rememberOpened:u,letterVisible:d,onFocusLetter:h,onHoverChange:g}){const[_,m]=X.useState(null),[E,M]=X.useState(!1),R=_??(c?"photo":No[e%No.length]),C=_!==null,S=X.useRef(null),v=X.useRef(null),T=X.useRef(null),D=X.useRef(null),U=X.useRef(null),L=X.useRef(null),N=X.useRef(null),z=X.useRef(null),P=X.useRef({start:0,yaw:0,settled:!1,reduced:!1}),x=X.useRef(1),y=X.useMemo(()=>new Float32Array(wv*3),[]);function B(k){if(!s.current||k.nativeEvent.button!==0||k.distance>_d||k.delta>Y_||(k.stopPropagation(),!S.current))return;if(C){z.current&&h(d?null:e);return}if(R==="love"||R==="wish"||R==="bless"){const q=XU(e,R),re=Ot.getState().wishCards,fe=R==="wish"&&re.length&&q%4===0?re[Math.floor(q/4)%re.length]:null;if(fe)z.current={kind:"wish",id:fe.id};else if(R==="love"){const[pe,_e]=Nv[q%Nv.length];z.current={kind:"love",zh:pe,en:_e}}else if(R==="bless"){const[pe,_e]=Ov[q%Ov.length];z.current={kind:"bless",zh:pe,en:_e}}else{const[pe,_e]=Lv[q%Lv.length];z.current={kind:"mail",zh:pe,en:_e}}o(e),h(e)}const G=S.current.worldToLocal(k.camera.getWorldPosition(new et));P.current={start:performance.now(),yaw:Math.atan2(G.x,G.z),settled:!1,reduced:window.matchMedia("(prefers-reduced-motion: reduce)").matches},u(e,c),m(R)}Pn((k,G)=>{if(S.current){const Me=E&&(!C||z.current)?1.12:1;Math.abs(x.current-Me)>.002&&(x.current=ln.lerp(x.current,Me,Math.min(1,G*14)),S.current.scale.setScalar(x.current))}if(!C||!v.current||P.current.settled)return;const q=P.current,re=(performance.now()-q.start)/1e3,fe=ln.smoothstep,pe=q.reduced?1:fe(re,0,.31),_e=q.reduced?1:fe(re,.13,.57);if(v.current.rotation.x=-2.1*pe,T.current)if(T.current.visible=_e>.01,T.current.rotation.y=q.yaw,R==="jack"&&D.current&&U.current){const Me=Math.max(0,re-.3),Ne=q.reduced||re>1.9?0:Math.sin(Me*14)*Math.exp(-Me*2.9),we=_e*(1+.35*Ne);D.current.scale.y=we,U.current.position.y=.59*we,U.current.rotation.z=.16*Ne}else T.current.position.y=.025+.64*_e;if(N.current&&(N.current.style.opacity=String(_e),N.current.style.transform=`translateY(${(1-_e)*13}px) rotate(-2deg) scale(${.88+.12*_e})`),L.current){const Me=(re-.2)/.84;if(L.current.visible=!q.reduced&&Me>0&&Me<1,L.current.visible){for(let Ne=0;Ne<wv;Ne++){const we=Ne*2.39996,gt=Me*(.22+.025*Ne);y[Ne*3]=Math.cos(we)*gt,y[Ne*3+1]=.48+Me*(.52+Ne%3*.13),y[Ne*3+2]=Math.sin(we)*gt}L.current.geometry.getAttribute("position").needsUpdate=!0,L.current.material.opacity=Math.min(Me*8,1-Me)}}re>=1.9&&(q.settled=!0)});const Z=e%2===0?"#ffffff":"#ffe29a",j=E&&(!C||z.current)?.24:0,W=z.current;return F.jsxs("group",{ref:S,name:`gift-${e+1}-${R}`,onClick:B,onPointerOver:k=>{k.distance<=_d&&(k.stopPropagation(),M(!0),g(!0))},onPointerOut:()=>{M(!1),g(!1)},children:[F.jsx("mesh",{geometry:i.shell,castShadow:!0,receiveShadow:!0,children:F.jsx("meshStandardMaterial",{color:a,roughness:.3,metalness:.4,emissive:"#ffe29a",emissiveIntensity:j})}),F.jsx("mesh",{geometry:i.bands,children:F.jsx("meshStandardMaterial",{color:Z,roughness:.36,metalness:e%2===0?.05:.35})}),F.jsxs("group",{name:"lid",ref:v,position:[0,.5,-.3],children:[F.jsx("mesh",{geometry:i.lid,castShadow:!0,receiveShadow:!0,children:F.jsx("meshStandardMaterial",{color:a,roughness:.3,metalness:.4,emissive:"#ffe29a",emissiveIntensity:j})}),F.jsx("mesh",{geometry:i.lidBands,children:F.jsx("meshStandardMaterial",{color:Z,roughness:.36,metalness:e%2===0?.05:.35})})]}),C&&F.jsxs(F.Fragment,{children:[!W&&F.jsx("group",{ref:T,name:R,position:[0,.23,0],visible:!1,children:R==="jack"?F.jsxs(F.Fragment,{children:[F.jsx("mesh",{ref:D,geometry:i.spring,children:F.jsx("meshStandardMaterial",{color:"#d9b776",metalness:.65,roughness:.3})}),F.jsx("group",{ref:U,name:"jack-head",children:F.jsx(kU,{parts:i})})]}):R==="photo"?c&&F.jsx(X.Suspense,{fallback:null,children:F.jsx(YU,{url:c})}):F.jsx(jU,{kind:R,parts:i})}),W&&d&&F.jsx(qU,{letter:W,paper:N,onClose:()=>h(null)}),F.jsxs("points",{ref:L,visible:!1,frustumCulled:!1,raycast:()=>{},children:[F.jsx("bufferGeometry",{children:F.jsx("bufferAttribute",{attach:"attributes-position",args:[y,3]})}),F.jsx("pointsMaterial",{color:"#ffdc86",size:.037,transparent:!0,blending:Zi,depthWrite:!1})]})]})]})}const KU=()=>{const e=X.useRef(null),a=Ot(P=>P.morphProgress),i=yn.giftCount,s=Ot(P=>P.showExamplePhotos?Dv:P.uploadedPhotoUrls),o=X.useRef(new Map),c=(P,x)=>{o.current.set(P,x)},u=X.useMemo(()=>{const P=new Map,x=new Set;for(const[B,Z]of o.current)Z&&(s.includes(Z)||Dv.includes(Z))&&(P.set(B,Z),x.add(Z));const y=s.filter(B=>!x.has(B));for(let B=0,Z=0;B<i&&Z<y.length;B++){const j=(No.length+B)%i;o.current.has(j)||P.set(j,y[Z++])}return P},[s,i]),{chaosPositions:d,targetPositions:h,scales:g}=X.useMemo(()=>{const P=fh(i,"ornament"),x=Math.max(_f.length,i-Uv);for(let y=0;y<i;y++)if(y>=x){const B=y-x,Z=B<10,j=Z?10:Uv-10,k=(Z?B:B-10)/j*Math.PI*2+(Z?.18:.48)+B*37%11*.025,G=Z?4.35+B%3*.42:5.65+B%4*.36,q=-8.75+(Z&&B%3===0?.48:0)+B%2*.12;P.targetPositions[y*3]=Math.cos(k)*G,P.targetPositions[y*3+1]=q,P.targetPositions[y*3+2]=Math.sin(k)*G,P.scales[y]=Z?.88+B%3*.14:.78+B%4*.12}else P.scales[y]=Math.max(.42,P.scales[y]*.72+.32);return P},[i]),_=X.useMemo(WU,[]);X.useEffect(()=>()=>{Object.values(_).forEach(P=>P.dispose())},[_]);const m=X.useMemo(()=>{const P=[$a.giftRed,$a.giftGreen,$a.giftBlue,$a.giftGold,$a.ornamentRed,"#9f1239","#0f766e","#7e22ce","#b45309","#be185d"];return Array.from({length:i},(x,y)=>{var B;return((B=_f[y])==null?void 0:B.color)??P[y%P.length]})},[i]),E=tn(P=>P.clock),M=X.useRef(new Map),R=P=>{M.current.set(P,E.elapsedTime)},C=X.useRef(!1),[S,v]=X.useState(null),T=X.useRef(0),D=tn(P=>P.events.connected||P.gl.domElement),U=tn(P=>P.gl.domElement),L=P=>{T.current=Math.max(0,T.current+(P?1:-1)),T.current>0?U.dataset.hoverGift="true":delete U.dataset.hoverGift};X.useEffect(()=>()=>{delete U.dataset.hoverGift},[U]),X.useEffect(()=>{let P=-1,x=0,y=0;const B=k=>{C.current=k.isPrimary&&k.button===0&&k.target===U,P=k.pointerId,x=k.clientX,y=k.clientY},Z=k=>{k.pointerId===P&&Math.hypot(k.clientX-x,k.clientY-y)>Y_&&(C.current=!1)},j=()=>{C.current=!1},W=k=>{k.key==="Escape"&&v(null)};return D.addEventListener("pointerdown",B,!0),document.addEventListener("pointermove",Z,!0),document.addEventListener("pointercancel",j,!0),window.addEventListener("blur",j),window.addEventListener("keydown",W),()=>{D.removeEventListener("pointerdown",B,!0),document.removeEventListener("pointermove",Z,!0),document.removeEventListener("pointercancel",j,!0),window.removeEventListener("blur",j),window.removeEventListener("keydown",W)}},[D,U]);const N=X.useRef([]),z=P=>P<.5?4*P*P*P:1-Math.pow(-2*P+2,3)/2;return Pn(({clock:P})=>{if(e.current){const x=z(a);N.current.forEach((y,B)=>{if(!y)return;const Z=B*3,j=d[Z],W=d[Z+1],k=d[Z+2],G=h[Z],q=h[Z+1],re=h[Z+2],fe=_f[B],pe=ln.lerp((fe==null?void 0:fe.scattered[0])??j,(fe==null?void 0:fe.resting[0])??G,x),_e=ln.lerp((fe==null?void 0:fe.scattered[1])??W,(fe==null?void 0:fe.resting[1])??q,x),Me=ln.lerp((fe==null?void 0:fe.scattered[2])??k,(fe==null?void 0:fe.resting[2])??re,x);if(y.position.set(pe,_e,Me),a<.5){const we=M.current.get(B)??P.elapsedTime;y.position.y+=Math.sin(we*2+B)*.05,y.rotation.x=Math.sin(we+B)*.2,y.rotation.z=Math.cos(we+B)*.2}else y.rotation.set(0,B,0);const Ne=(fe?.55:g[B])*(.8+.2*x);y.scale.setScalar(Ne)})}}),F.jsx("group",{ref:e,children:m.map((P,x)=>F.jsx("group",{ref:y=>{y&&(N.current[x]=y)},children:F.jsx(ZU,{index:x,color:P,parts:_,tap:C,steadyLetter:R,photoUrl:u.get(x),rememberOpened:c,letterVisible:S===x,onFocusLetter:v,onHoverChange:L})},x))})},QU=()=>{const e=X.useRef(null),{ribbonProgress:a,treeState:i}=Ot(h=>h),s=X.useMemo(()=>j_(yn.treeHeight,yn.treeRadius+.2,5.5),[]),{positions:o,progressAttr:c,scales:u}=X.useMemo(()=>{const g=new Float32Array(15e3),_=new Float32Array(5e3),m=new Float32Array(5e3);for(let E=0;E<5e3;E++){const M=E/5e3,R=s.getPointAt(M),C=Math.random()*Math.PI*2,S=Math.random()*.4;g[E*3]=R.x+Math.cos(C)*S,g[E*3+1]=R.y+(Math.random()-.5)*.3,g[E*3+2]=R.z+Math.sin(C)*S,_[E]=M,m[E]=Math.random()}return{positions:g,progressAttr:_,scales:m}},[s]),d=X.useMemo(()=>new xt($a.ribbon),[]);return Pn(({clock:h},g)=>{if(e.current){e.current.uniforms.uTime.value=h.elapsedTime;let _=0;i===Tn.RIDE_RIBBON&&a<.99?_=1:_=0;const m=e.current.uniforms.uOpacityMultiplier.value;e.current.uniforms.uOpacityMultiplier.value=ln.lerp(m,_,g*3),e.current.uniforms.uVisibleProgress.value=a}}),F.jsxs("points",{children:[F.jsxs("bufferGeometry",{children:[F.jsx("bufferAttribute",{attach:"attributes-position",count:o.length/3,array:o,itemSize:3}),F.jsx("bufferAttribute",{attach:"attributes-aProgress",count:c.length,array:c,itemSize:1}),F.jsx("bufferAttribute",{attach:"attributes-aScale",count:u.length,array:u,itemSize:1})]}),F.jsx("ribbonParticleMaterial",{ref:e,uColor:d,transparent:!0,depthWrite:!1,blending:Zi})]})},JU=()=>{const e=X.useRef(null),a=X.useRef(null),i=X.useRef(null),{morphProgress:s,treeState:o,ribbonProgress:c}=Ot(h=>h),u=yn.treeHeight/2+.25,d=X.useMemo(()=>{const h=new jd,g=5,_=.5,m=.22;for(let R=0;R<g*2;R++){const C=R/(g*2)*Math.PI*2+Math.PI/2,S=R%2===0?_:m,v=Math.cos(C)*S,T=Math.sin(C)*S;R===0?h.moveTo(v,T):h.lineTo(v,T)}h.closePath();const E={steps:1,depth:.15,bevelEnabled:!0,bevelThickness:.05,bevelSize:.05,bevelSegments:2},M=new Wd(h,E);return M.center(),M},[]);return Pn(({clock:h})=>{if(!e.current||!a.current)return;let _=s>.85?1:0;const m=o===Tn.RIDE_RIBBON&&c>.95;m&&(_=1.3);const E=e.current.scale.x,M=ln.lerp(E,_,.1);if(e.current.scale.setScalar(M),e.current.rotation.y=h.elapsedTime*1.5,i.current&&a.current){const R=a.current.material;let C=2;m?C=8:o===Tn.RIDE_FIREWORK&&(C=4+Math.sin(h.elapsedTime*3)),i.current.intensity=ln.lerp(i.current.intensity,C,.1),R.emissiveIntensity=ln.lerp(R.emissiveIntensity,C,.1)}}),F.jsxs("group",{ref:e,position:[0,u,0],children:[F.jsx("mesh",{ref:a,geometry:d,castShadow:!0,children:F.jsx("meshStandardMaterial",{color:"#ffd700",emissive:"#ffaa00",emissiveIntensity:2,roughness:.2,metalness:.8,toneMapped:!1})}),F.jsx("pointLight",{ref:i,color:"#ffcc00",distance:15,decay:2})]})},$U=()=>{const e=X.useRef(null),a=4500,i=X.useMemo(()=>{const s=new Float32Array(a*3),o=yn.treeRadius;for(let c=0;c<a;c++){let u=o;const d=c%3;d===0&&(u*=1.1),d===1&&(u*=1.3),d===2&&(u*=1.5),u+=(Math.random()-.5)*.2;const h=c/a*Math.PI*2*3+Math.random()*.5;s[c*3]=u*Math.cos(h),s[c*3+1]=-18/2-.5,s[c*3+2]=u*Math.sin(h)}return s},[]);return Pn(({clock:s})=>{e.current&&(e.current.uniforms.uTime.value=s.elapsedTime)}),F.jsxs("points",{children:[F.jsx("bufferGeometry",{children:F.jsx("bufferAttribute",{attach:"attributes-position",count:a,array:i,itemSize:3})}),F.jsx("ringMaterial",{ref:e,transparent:!0,depthWrite:!1,blending:Zi,uColor:new xt("#ffd700")})]})},eD=e=>`/christmas-tree/static/photos/${encodeURIComponent(e)}`,tD=Hv.map(e=>`/christmas-tree/static/examples/${e}`),nD=[{height:.22,angle:2.34,scattered:[-4.1,-1.65,1.1]},{height:.49,angle:.83,scattered:[3.05,.5,1.05]},{height:.73,angle:1.8,scattered:[-.62,2.05,1.25]}],iD=({position:e,rotation:a,scale:i,delayOffset:s,texture:o,isLandscape:c})=>{const u=c?1:.8,d=c?.8:1,h=.02,g=d*.05,_=u*.0625,m=d*.25,E=u-_*2,M=d-(g+m),R=X.useRef(null);Pn(({clock:T})=>{if(!R.current)return;const D=T.elapsedTime,U=Math.sin(D*1.5+s)*.05,L=Math.cos(D*1.2+s)*.05;R.current.rotation.x=a.x+U,R.current.rotation.z=a.z+L,R.current.rotation.y=a.y});const C=(m-g)/2,S=E/M,v=o!=null&&o.image?o.image.width/o.image.height:S;if(o)if(o.wrapS=Vl,o.wrapT=Vl,o.colorSpace=Cn,v>S){const T=S/v;o.repeat.set(T,1),o.offset.set((1-T)/2,0)}else{const T=v/S;o.repeat.set(1,T),o.offset.set(0,(1-T)/2)}return F.jsxs("group",{ref:R,position:e,scale:i,children:[F.jsxs("mesh",{position:[0,d/2+.05,0],castShadow:!0,children:[F.jsx("torusGeometry",{args:[.05,.01,8,16]}),F.jsx("meshStandardMaterial",{color:$a.ornamentGold,metalness:.8,roughness:.2})]}),F.jsxs("mesh",{castShadow:!0,receiveShadow:!0,children:[F.jsx("boxGeometry",{args:[u,d,h]}),F.jsx("meshStandardMaterial",{color:"#ffffff",roughness:.4,metalness:0})]}),F.jsxs("mesh",{position:[0,C,h/2],children:[F.jsx("planeGeometry",{args:[E,M]}),F.jsx("meshStandardMaterial",{color:"#000000",roughness:.8,metalness:0})]}),F.jsxs("mesh",{position:[0,C,h/2+.002],children:[F.jsx("planeGeometry",{args:[E,M]}),F.jsx("meshBasicMaterial",{color:"#ffffff",map:o??void 0,toneMapped:!1})]})]})},aD=()=>{const e=X.useRef(null),a=Ot(m=>m.morphProgress),i=Ot(m=>m.uploadedPhotoUrls),s=Ot(m=>m.sharedPhotoBranches),o=Ot(m=>m.showExamplePhotos),c=X.useMemo(()=>tS.map(eD),[]),u=c.length===0&&o,d=c.length>0?c:u?tD:i,h=d.length,g=X.useMemo(()=>{if(h===0)return[];const m=[],E=yn.treeHeight,M=yn.treeRadius,R=yn.chaosRadius;for(let C=0;C<h;C++){const S=u?nD[C]:void 0,v=1/h,T=(S==null?void 0:S.height)??C*v+Math.random()*v*.8,D=T*E-E/2,U=(1-T)*M,L=(S==null?void 0:S.angle)??Math.random()*Math.PI*2,N=Math.cos(L)*U*1.1,z=Math.sin(L)*U*1.1,P=new et(N,D,z),x=S?new et(S.scattered[0],S.scattered[1],S.scattered[2]):k_(R),y=s[d[C]];y!==void 0&&(Ro(y,1,P),Ro(y,0,x));const B=Math.atan2(P.x,P.z),Z=new lc((Math.random()-.5)*.15,B,(Math.random()-.5)*.15);m.push({id:C,cPos:x,tPos:P,rotation:Z,baseScale:.7,delayOffset:Math.random()*10,photoUrl:d[C]})}return m},[h,d,u,s]),_=m=>m<.5?4*m*m*m:1-Math.pow(-2*m+2,3)/2;return h===0?null:F.jsx("group",{ref:e,children:g.map(m=>F.jsx(rD,{item:m,morphProgress:a,ease:_},m.id))})},rD=({item:e,morphProgress:a,ease:i})=>F.jsx(sD,{item:e,morphProgress:a,ease:i}),sD=({item:e,morphProgress:a,ease:i})=>{const s=X.useRef(null),o=e.photoUrl,c=Uo(o);X.useEffect(()=>()=>{o.startsWith("blob:")&&!Ot.getState().uploadedPhotoUrls.includes(o)&&(Uo.clear(o),c.dispose())},[o,c]);const u=X.useMemo(()=>{const d=c==null?void 0:c.image;return!!d&&d.width>d.height},[c]);return Pn(()=>{if(!s.current)return;const d=i(a);s.current.position.lerpVectors(e.cPos,e.tPos,d);const h=e.baseScale;s.current.scale.setScalar(h)}),F.jsx("group",{ref:s,children:F.jsx(iD,{position:new et(0,0,0),rotation:e.rotation,scale:1,delayOffset:e.delayOffset,texture:c,isLandscape:u})})},oD=new Intl.DateTimeFormat("sv-SE",{timeZone:"Asia/Shanghai",year:"numeric",month:"2-digit",day:"2-digit"});function Pv(e){e.toggleAttribute("data-more",e.scrollHeight-e.clientHeight-e.scrollTop>1)}function lD({card:e,open:a,dimensions:i}){const s=Ot(h=>h.language==="zh"),o=Ot(h=>h.readWish),c=X.useRef(null),u=X.useRef(null),d=oD.format(e.createdAt);return X.useLayoutEffect(()=>{const h=c.current;if(!h)return;const g=()=>{const m=h.offsetWidth,E=h.offsetHeight;!m||!E||(i.current={width:m,height:E},h.style.setProperty("--fold-x",String(23/m)),h.style.setProperty("--fold-y",String(30/E)),u.current&&Pv(u.current))};g();const _=new ResizeObserver(g);return _.observe(h),()=>_.disconnect()},[i]),F.jsxs("div",{className:"branch-letter","data-open":a,style:{"--tilt":`${e.id%2?-8:6}deg`},children:[F.jsx("span",{className:"wish-thread","aria-hidden":"true"}),F.jsx("button",{type:"button",id:`wish-pick-${e.id}`,className:"wish-pick","aria-label":s?`${a?"合起":"展开"}第 ${Math.abs(e.id)} 张愿望信纸`:`${a?"Fold":"Unfold"} wish ${Math.abs(e.id)}`,"aria-expanded":a,"aria-controls":`wish-ink-${e.id}`,onClick:()=>o(a?null:e.id)}),F.jsxs("article",{ref:c,className:"wish-paper","aria-hidden":!a,children:[F.jsx("div",{className:"wish-leaf wish-leaf--lower","aria-hidden":"true"}),F.jsxs("div",{className:"wish-leaf wish-leaf--upper","aria-hidden":"true",children:[F.jsx("div",{className:"wish-leaf__front"}),F.jsx("div",{className:"wish-leaf__back",children:F.jsxs("svg",{viewBox:"0 0 160 70",preserveAspectRatio:"none",children:[F.jsx("path",{d:"M0 2 74 44 Q80 48 86 44 L160 2",fill:"none",stroke:"#b6a27a",strokeWidth:"2"}),F.jsx("circle",{cx:"80",cy:"43",r:"11",fill:"#9a4939"}),F.jsx("path",{d:"m80 36 1.8 4.8 4.7 1.5-4.7 1.7-1.8 4.5-1.6-4.5-4.6-1.7 4.6-1.5z",fill:"#e0b292"})]})})]}),F.jsxs("div",{ref:u,id:`wish-ink-${e.id}`,className:"wish-ink",tabIndex:a?0:-1,role:"region","aria-label":s?"愿望原文":"Your written wish",onScroll:h=>Pv(h.currentTarget),onWheel:h=>{h.currentTarget.scrollHeight>h.currentTarget.clientHeight&&h.stopPropagation()},onPointerDown:h=>{h.currentTarget.scrollHeight>h.currentTarget.clientHeight&&h.stopPropagation()},children:[F.jsx("p",{children:e.text}),F.jsx("time",{dateTime:d,children:d.replaceAll("-",".")})]})]})]})}const cD=new Float32Array([0,0,0]),uD=Date.parse("2026-12-25T00:00:00+08:00");function fD({card:e}){const a=X.useRef(null),i=X.useRef(null),s=X.useRef(null),o=X.useRef({width:0,height:0}),c=X.useRef(performance.now()),u=X.useRef(-1/0),d=X.useRef(0),h=X.useMemo(()=>new et,[]),g=Ot(_=>_.readingCardId===e.id);return Pn(({camera:_,size:m})=>{if(!a.current||!i.current)return;const{morphProgress:E,treeState:M,readWish:R}=Ot.getState();Ro(e.branch,E,a.current.position),a.current.getWorldPosition(h);const C=h.distanceTo(_.position),S=Math.hypot(h.x,h.z)*Math.hypot(_.position.x,_.position.z),v=S?(h.x*_.position.x+h.z*_.position.z)/S:1;h.project(_);const T=!M.startsWith("RIDE")&&h.z<1&&h.z>-1&&Math.abs(h.x)<1&&Math.abs(h.y)<1&&v>0,D=performance.now(),U=1-ln.smoothstep((D-c.current)/1e3,4,6),L=1-ln.smoothstep(C,20,36);g&&(u.current=D);const N=1-ln.smoothstep(D-u.current,700,1250),z=T?Math.max(U,L,N)*ln.smoothstep(v,0,.24):0;if(i.current.opacity=(1-z)*(v>0?.94:.32),!s.current)return;const P=String(Math.round(z*100)/100);if(s.current.style.opacity!==P&&(s.current.style.opacity=P,s.current.style.visibility=z>.02?"visible":"hidden",s.current.inert=z<.32),!g){d.current=0;return}if(!T){R(null);return}const{width:x,height:y}=o.current,B=(1+h.x)*m.width/2,Z=(1-h.y)*m.height/2+7;if(!d.current){const k=h.x<-.04?-1:1,G=k<0?B:m.width-B;d.current=G>=x-16?k:B<m.width/2?1:-1}const j=ln.clamp(B+d.current*(x/2-18),12+x/2,m.width-12-x/2)-B,W=ln.clamp(Z+y/2-3,12+y/2,m.height-Math.min(76,m.height*.14)-y/2)-Z;s.current.style.setProperty("--shift-x",`${j.toFixed(1)}px`),s.current.style.setProperty("--shift-y",`${W.toFixed(1)}px`)}),F.jsxs("group",{ref:a,children:[F.jsxs("points",{raycast:()=>{},children:[F.jsx("bufferGeometry",{children:F.jsx("bufferAttribute",{attach:"attributes-position",args:[cD,3]})}),F.jsx("pointsMaterial",{ref:i,color:"#ffdd91",size:.15,transparent:!0,blending:Zi,depthWrite:!1})]}),F.jsx(y_,{ref:s,className:"wish-anchor",wrapperClass:g?"wish-mount is-reading":"wish-mount",style:{pointerEvents:"none"},zIndexRange:[2,2],children:F.jsx(lD,{card:e,open:g,dimensions:o})})]})}function dD(){const e=Ot(u=>u.wishCards),a=Ot(u=>u.showExampleCards),i=Ot(u=>u.language),s=X.useMemo(()=>{if(!a)return e;const u=new Set(e.map(h=>h.branch));return[...zv.filter(h=>!u.has(h.branch)).map(h=>({id:h.id,branch:h.branch,text:i==="zh"?h.zh:h.en,createdAt:uD})),...e]},[e,a,i]),o=tn(u=>u.events.connected||u.gl.domElement),c=s.length>0;return X.useEffect(()=>{if(!c)return;const u=o.ownerDocument;let d=null;const h=()=>{d=null},g=R=>{d=R.isPrimary&&R.button===0?{id:R.pointerId,x:R.clientX,y:R.clientY}:null},_=R=>{d&&R.pointerId===d.id&&Math.hypot(R.clientX-d.x,R.clientY-d.y)>8&&h()},m=R=>{const C=R.target;if(!(C instanceof Element))return;const S=R.detail!==0&&(!d||Math.hypot(R.clientX-d.x,R.clientY-d.y)>8);if(h(),S){C.closest(".wish-pick")&&R.stopPropagation();return}!C.closest(".branch-letter")&&Ot.getState().readingCardId!==null&&Ot.getState().readWish(null)},E=R=>{var S;const C=Ot.getState();R.key!=="Escape"||C.readingCardId===null||((S=u.getElementById(`wish-pick-${C.readingCardId}`))==null||S.focus({preventScroll:!0}),C.readWish(null))},M=()=>{Ot.getState().readingCardId!==null&&Ot.getState().readWish(null)};return o.addEventListener("pointerdown",g,!0),u.addEventListener("pointermove",_,!0),u.addEventListener("pointercancel",h,!0),o.addEventListener("click",m,!0),o.addEventListener("wheel",M,{passive:!0}),window.addEventListener("blur",h),window.addEventListener("keydown",E),()=>{o.removeEventListener("pointerdown",g,!0),u.removeEventListener("pointermove",_,!0),u.removeEventListener("pointercancel",h,!0),o.removeEventListener("click",m,!0),o.removeEventListener("wheel",M),window.removeEventListener("blur",h),window.removeEventListener("keydown",E)}},[o,c]),F.jsx(F.Fragment,{children:s.map(u=>F.jsx(fD,{card:u},u.id))})}const q_=5500,hD=({tree:e})=>{const a=Ot(m=>m.flyingCard),i=Ot(m=>m.treeState),s=tn(m=>m.get),[o,c]=X.useState(null),[u,d]=X.useState([]),h=X.useRef(0),g=X.useRef(!1),_=X.useRef(0);return X.useEffect(()=>{i===Tn.RIDE_FIREWORK?(_.current=Date.now(),g.current=!1):_.current=0},[i]),X.useEffect(()=>{const m=e.current;if(!a){c(null);return}if(!(m!=null&&m.parent))return;const{camera:E,size:M}=s(),{morphProgress:R,wishCards:C,showExampleCards:S}=Ot.getState(),v=S?[...C,...zv.map(x=>({id:x.id,branch:x.branch,text:x.zh,createdAt:0}))]:C,T=ty(m,E,R,v,M),D=Ro(T,R,new et).applyMatrix4(m.matrix),U=E.getWorldPosition(new et),L=U.distanceTo(m.parent.localToWorld(D.clone())),N=new et(0,-.86,.5).unproject(E).sub(U).normalize(),z=m.parent.worldToLocal(U.addScaledVector(N,L*.62)),P=z.clone().lerp(D,.48);P.y+=Math.min(5,L*.12),P.addScaledVector(new et(1,0,0).applyQuaternion(E.quaternion),(a.id%2?1:-1)*Math.min(3.2,L*.08)),c({id:a.id,branch:T,startTime:Date.now(),curve:new jg(z,P,D)})},[a,s,e]),Pn(()=>{var M;const m=Date.now();if(i===Tn.RIDE_FIREWORK){const R=m-_.current;if(R>9e3&&!g.current){g.current=!0;const C=vD(700);d(S=>[...S,{id:m+Math.random(),startTime:m,position:new et(0,8,0),colors:C.colors,scale:1,particleCount:C.particleCount,positions:C.positions,velocities:C.velocities}])}if(R>2500&&m-h.current>300){h.current=m;const C=2+Math.floor(Math.random()*2);for(let S=0;S<C;S++){const v=Math.random()*Math.PI*2,T=30+Math.random()*20,D=(Math.random()-.2)*20,U=new et(Math.cos(v)*T,D,Math.sin(v)*T),L=1.2,N=520,z=new Float32Array(N*3),P=_l[Math.floor(Math.random()*_l.length)],x=new xt(P);for(let y=0;y<N;y++)z[y*3]=x.r,z[y*3+1]=x.g,z[y*3+2]=x.b;d(y=>[...y,{id:m+Math.random(),startTime:m,position:U,colors:z,scale:L,particleCount:N}])}}}const E=Ot.getState();if(o&&e.current&&((M=E.flyingCard)==null?void 0:M.id)===o.id){const R=Ro(o.branch,E.morphProgress,o.curve.v2).applyMatrix4(e.current.matrix);if(m-o.startTime>=q_){const C=Math.random()<.2,S=400,v=new Float32Array(S*3),T=()=>_l[Math.floor(Math.random()*_l.length)],D=new xt(T());for(let L=0;L<S;L++)C&&D.set(T()),D.toArray(v,L*3);const U={id:o.id,startTime:m,position:R.clone(),colors:v,scale:.8,particleCount:S};d(L=>[...L,U]),E.landWish(o.id,o.branch),E.triggerAbsorption(C),c(null)}}u.some(R=>m-R.startTime>=2e3)&&d(R=>R.filter(C=>m-C.startTime<2e3))}),F.jsxs("group",{children:[o&&F.jsx(pD,{wish:o},o.id),u.map(m=>F.jsx(mD,{explosion:m},m.id))]})},pD=({wish:e})=>{const a=X.useRef(null),i=X.useRef(null),s=300,o=X.useRef(new Float32Array(s*3)),c=X.useRef(0),u=80,{positions:d,sizes:h,offsets:g}=X.useMemo(()=>{const _=new Float32Array(u*3),m=new Float32Array(u),E=new Float32Array(u);for(let M=0;M<u;M++)m[M]=Math.random()*15+10,E[M]=Math.random()*100;return{positions:_,sizes:m,offsets:E}},[]);return Pn(()=>{if(!a.current)return;const _=Date.now(),m=Math.min(1,(_-e.startTime)/q_),E=m<.5?16*m*m*m*m*m:1-Math.pow(-2*m+2,5)/2,M=e.curve.getPoint(E);if(a.current.position.copy(M),a.current.material.uniforms.uTime.value=_/1e3,i.current){const R=o.current,C=c.current;R[C*3]=M.x,R[C*3+1]=M.y,R[C*3+2]=M.z,c.current=(C+1)%s,i.current.geometry.attributes.position.needsUpdate=!0}}),F.jsxs("group",{children:[F.jsxs("points",{ref:a,children:[F.jsxs("bufferGeometry",{children:[F.jsx("bufferAttribute",{attach:"attributes-position",count:u,array:d,itemSize:3}),F.jsx("bufferAttribute",{attach:"attributes-aSize",count:u,array:h,itemSize:1}),F.jsx("bufferAttribute",{attach:"attributes-aOffset",count:u,array:g,itemSize:1})]}),F.jsx("wishParticleMaterial",{transparent:!0,depthWrite:!1,blending:Zi,uColorCore:new xt("#ff1493"),uColorGlow:new xt("#ffb74d")})]}),F.jsxs("points",{ref:i,children:[F.jsx("bufferGeometry",{children:F.jsx("bufferAttribute",{attach:"attributes-position",count:s,array:o.current,itemSize:3})}),F.jsx("pointsMaterial",{size:.2,color:"#ffd700",transparent:!0,opacity:.3,blending:Zi,depthWrite:!1})]})]})},mD=({explosion:e})=>{const a=X.useRef(null),i=e.particleCount,{positions:s,velocities:o}=X.useMemo(()=>{if(e.positions&&e.velocities)return{positions:e.positions,velocities:e.velocities};const c=new Float32Array(i*3),u=new Float32Array(i*3);for(let d=0;d<i;d++){c[d*3]=0,c[d*3+1]=0,c[d*3+2]=0;const h=Math.random()*Math.PI*2,g=Math.acos(2*Math.random()-1),_=Math.random()*10+15;u[d*3]=_*Math.sin(g)*Math.cos(h),u[d*3+1]=_*Math.sin(g)*Math.sin(h),u[d*3+2]=_*Math.cos(g)}return{positions:c,velocities:u}},[i,e.positions,e.velocities]);return Pn((c,u)=>{if(!a.current)return;const d=(Date.now()-e.startTime)/1e3,h=a.current.geometry.attributes.position,g=h.array,_=e.scale;for(let E=0;E<i;E++){const M=Math.max(0,1-d*.8);g[E*3]+=o[E*3]*_*u*M,g[E*3+1]+=o[E*3+1]*_*u*M,g[E*3+2]+=o[E*3+2]*_*u*M}h.needsUpdate=!0;const m=a.current.material;m.opacity=Math.max(0,1-d*1)}),F.jsxs("points",{ref:a,position:e.position,children:[F.jsxs("bufferGeometry",{children:[F.jsx("bufferAttribute",{attach:"attributes-position",count:i,array:s,itemSize:3}),F.jsx("bufferAttribute",{attach:"attributes-color",count:i,array:e.colors,itemSize:3})]}),F.jsx("pointsMaterial",{vertexColors:!0,size:.5*e.scale,transparent:!0,blending:Zi,depthWrite:!1})]})},vD=e=>{const a=new Float32Array(e*3),i=new Float32Array(e*3),s=new Float32Array(e*3),o=new xt("#ff4d6d"),c=new xt("#ffffff"),u=16,d=17,h=.25;for(let g=0;g<e;g++){const _=g/e*Math.PI*2,m=16*Math.pow(Math.sin(_),3),E=13*Math.cos(_)-5*Math.cos(2*_)-2*Math.cos(3*_)-Math.cos(4*_),M=m/u*h*16,R=E/d*h*16,C=(Math.random()-.5)*.6;a[g*3]=M,a[g*3+1]=R,a[g*3+2]=C;const S=new et(M,R,C).normalize(),v=2+Math.random()*1;i[g*3]=S.x*v,i[g*3+1]=S.y*v,i[g*3+2]=S.z*v;const T=(Math.sin(_)+1)/2,D=o.clone().lerp(c,T);s[g*3]=D.r,s[g*3+1]=D.g,s[g*3+2]=D.b}return{positions:a,velocities:i,colors:s,particleCount:e}},gD=()=>{const e=X.useRef(null),a=Ot(i=>i.morphProgress);return Pn(()=>{if(e.current){const i=ln.lerp(3,1,a),s=e.current.scale.x,o=ln.lerp(s,i,.1);e.current.scale.setScalar(o)}}),F.jsxs(F.Fragment,{children:[F.jsxs("group",{ref:e,children:[F.jsx(GU,{}),F.jsx(VU,{}),F.jsx(KU,{}),F.jsx(nc.Suspense,{fallback:null,children:F.jsx(aD,{})}),F.jsx(dD,{}),a>.6&&F.jsx($U,{}),F.jsx(QU,{}),F.jsx(JU,{})]}),F.jsx(hD,{tree:e})]})},_D=()=>{const e=ra?900:2e3,a=X.useRef(null),i=X.useRef(0),{positions:s,speeds:o,randomOffsets:c}=X.useMemo(()=>{const u=new Float32Array(e*3),d=new Float32Array(e),h=new Float32Array(e);for(let g=0;g<e;g++)u[g*3]=(Math.random()-.5)*100,u[g*3+1]=(Math.random()-.5)*80,u[g*3+2]=(Math.random()-.5)*60,d[g]=1.5+Math.random()*3,h[g]=Math.random()*100;return{positions:u,speeds:d,randomOffsets:h}},[]);return Pn((u,d)=>{if(!a.current)return;const h=Ot.getState(),g=h.morphProgress,m=h.isFlyingWish?.05:1,E=ln.damp(a.current.userData.speed||1,m,2,d);a.current.userData.speed=E,i.current+=d*E;const M=i.current,R=a.current.geometry.attributes.position.array;for(let C=0;C<e;C++){let S=R[C*3+1];const v=o[C];S-=v*d*E*(.2+.8*g);const T=Math.sin(M*.5+c[C])*.05*g;R[C*3]+=T*E,S<-40&&(S=40+Math.random()*15,R[C*3]=(Math.random()-.5)*100,R[C*3+2]=(Math.random()-.5)*60),R[C*3+1]=S}a.current.geometry.attributes.position.needsUpdate=!0}),F.jsxs("points",{ref:a,children:[F.jsx("bufferGeometry",{children:F.jsx("bufferAttribute",{attach:"attributes-position",count:e,array:s,itemSize:3})}),F.jsx("pointsMaterial",{color:"#ffffff",size:.2,transparent:!0,opacity:.8,sizeAttenuation:!0,depthWrite:!1,blending:Zi})]})},Z_=-10.5,K_=10.5,ED=100,SD={one:zl.ACTION.TOUCH_ROTATE,two:zl.ACTION.TOUCH_DOLLY_TRUCK,three:zl.ACTION.NONE},xD=new Gd(new et(-11,Z_,-11),new et(11,K_,11));function ho(e){return e===Tn.RIDE||e===Tn.RIDE_RIBBON||e===Tn.RIDE_FIREWORK||e===Tn.RIDE_PREPARE}function Iv(e,a,i,s){e.getTarget(a);const o=ln.clamp(a.y+i,Z_,K_);o!==a.y&&e.moveTo(a.x,o,a.z,s)}function Ul(e,a,i){var W,k;if(!ra){e.setLookAt(0,6,50,0,0,0,i);return}const{camera:s}=e;if(!(s instanceof va))return;const o=a.closest(".tree-touch"),c=(W=o==null?void 0:o.querySelector(".tree-ui-top"))==null?void 0:W.getBoundingClientRect(),u=(k=o==null?void 0:o.querySelector(".tree-ui-bottom"))==null?void 0:k.getBoundingClientRect(),d=a.getBoundingClientRect(),h=d.left+d.width/2,g=d.top+d.height/2,_=c?Math.min(h-c.left,c.right-h):d.width/2-8,m=((c==null?void 0:c.bottom)??d.top)+8,E=((u==null?void 0:u.top)??d.bottom)-8;if(_<=0||E<=m)return;const M=d.height/(2*Math.tan(ln.degToRad(s.getEffectiveFOV())/2)),R=(g-m)/M,C=(g-E)/M,S=Math.atan2(6,50),v=Math.sin(S),T=Math.cos(S),D=yn.treeRadius*1.5+.1,U=-18/2-.6,L=new et(1,0,0),N=new et(0,yn.treeHeight/2+.9,0).applyAxisAngle(L,S),z=new et(0,U,D).applyAxisAngle(L,S),P=(N.y-z.y+R*N.z-C*z.z)/(R-C),x=U*v+D*Math.hypot(T,M/_),y=Math.max(P,x),B=(N.y-R*(y-N.z)+z.y-C*(y-z.z))/2,Z=-2+B/T,j=ln.clamp(y-B*Math.tan(S),e.minDistance,e.maxDistance);e.setLookAt(0,Z+j*v,j*T,0,Z,0,i)}const TD=()=>{const e=X.useRef(null),{treeState:a,gestureTargetX:i,gestureTargetY:s,isCameraEnabled:o,ribbonProgress:c,setMorphProgress:u,setTreeState:d,setRibbonProgress:h}=Ot(U=>U),{camera:g,pointer:_}=tn(),m=tn(U=>U.size.width),E=tn(U=>U.gl.domElement),M=Ot(U=>U.homeViewRequest),R=tn(U=>U.events.connected||U.gl.domElement),C=X.useRef(null),S=X.useRef(null),v=X.useRef(null),T=X.useRef(a);X.useEffect(()=>{const U=e.current;!ra||!U||!m||(U.setBoundary(xD),ho(Ot.getState().treeState)||Ul(U,E,!1))},[g,E,m]),X.useEffect(()=>{const U=e.current;!M||!U||ho(Ot.getState().treeState)||Ul(U,E,!window.matchMedia("(prefers-reduced-motion: reduce)").matches)},[E,M]);const D=X.useMemo(()=>{const U=j_(yn.treeHeight,yn.treeRadius+10,5.5);return U.points.forEach(L=>L.y-=2),U.updateArcLengths(),U},[]);return X.useEffect(()=>{const U=L=>{var B;const N=Ot.getState();if(N.isCameraEnabled&&N.isHandDetected||ho(N.treeState))return;const z=L.deltaY*.0015,P=N.morphProgress,x=((B=e.current)==null?void 0:B.distance)??50;if(P>=.95&&z<0&&x<44)return;const y=Math.max(0,Math.min(1,P+z));N.setMorphProgress(y),y<.1&&N.treeState!==Tn.SCATTERED?N.setTreeState(Tn.SCATTERED):y>.5&&N.treeState===Tn.SCATTERED&&N.setTreeState(Tn.TREE_SHAPE)};return R.addEventListener("wheel",U,{passive:!0}),()=>R.removeEventListener("wheel",U)},[R]),X.useEffect(()=>{const U=N=>{N.target===E&&N.isPrimary&&(E.dataset.dragging="true")},L=()=>{delete E.dataset.dragging};return E.addEventListener("pointerdown",U),window.addEventListener("pointerup",L),window.addEventListener("pointercancel",L),window.addEventListener("blur",L),()=>{delete E.dataset.dragging,E.removeEventListener("pointerdown",U),window.removeEventListener("pointerup",L),window.removeEventListener("pointercancel",L),window.removeEventListener("blur",L)}},[E]),X.useEffect(()=>{const U=new et,L=N=>{const z=N.key.length===1?N.key.toLowerCase():N.key;if(!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight","w","a","s","d","+","=","-"].includes(z)||N.target instanceof HTMLElement&&(N.target.matches("input, textarea, select, .wish-ink")||N.target.isContentEditable))return;const P=Ot.getState(),x=e.current;if(!(x!=null&&x.enabled)||ho(P.treeState))return;N.preventDefault();const y=.08,B=.8;switch(z){case"ArrowLeft":case"a":x.rotate(-y,0,!0);break;case"ArrowRight":case"d":x.rotate(y,0,!0);break;case"ArrowUp":case"w":Iv(x,U,B,!0);break;case"ArrowDown":case"s":Iv(x,U,-B,!0);break;case"+":case"=":x.dolly(3.5,!0);break;case"-":x.dolly(-3.5,!0);break}};return window.addEventListener("keydown",L),()=>window.removeEventListener("keydown",L)},[]),X.useEffect(()=>{if(a===Tn.RIDE_PREPARE&&e.current){e.current.enabled=!1;const U=D.getPointAt(0),L=D.getTangentAt(0).normalize(),N=new et(0,U.y,0),z=U.clone().add(L).lerp(N,.3);e.current.setLookAt(U.x,U.y,U.z,z.x,z.y,z.z,!0);const P=setTimeout(()=>{d(Tn.RIDE)},1500);return()=>clearTimeout(P)}},[a,D,d]),X.useEffect(()=>{a===Tn.RIDE_FIREWORK&&e.current&&(e.current.enabled=!1,Ul(e.current,E,!0))},[E,a]),X.useEffect(()=>{const U=T.current;T.current=a,a===Tn.TREE_SHAPE&&e.current&&(e.current.enabled=!0,C.current=null,S.current=null,v.current=null,(!ra||ho(U))&&Ul(e.current,E,!0))},[E,a]),Pn((U,L)=>{if(a===Tn.RIDE_RIBBON){const z=Math.min(1,c+L*.25);h(z),z>=1&&(v.current===null&&(v.current=U.clock.elapsedTime),U.clock.elapsedTime-v.current>1&&(v.current=null,d(Tn.RIDE_PREPARE)));return}if(a===Tn.RIDE){C.current===null&&(C.current=U.clock.elapsedTime);const N=U.clock.elapsedTime-C.current;let P=Math.min(N/90,1);const x=D.getPointAt(P);g.position.copy(x);const y=D.getTangentAt(P).normalize(),B=x.clone().add(y),Z=new et(0,x.y,0),j=new et().lerpVectors(B,Z,.3);g.lookAt(j);const W=-_.x*(Math.PI/3),k=_.y*(Math.PI/4);g.rotateY(W),g.rotateX(k),e.current&&(e.current.enabled=!1),P>=1&&(C.current=null,d(Tn.RIDE_FIREWORK));return}if(a===Tn.RIDE_FIREWORK){S.current===null&&(S.current=U.clock.elapsedTime),U.clock.elapsedTime-S.current>12.5&&(S.current=null,d(Tn.TREE_SHAPE));return}if(a===Tn.RIDE_PREPARE){e.current&&(e.current.enabled=!1);return}if(e.current){e.current.enabled||(e.current.enabled=!0);const N=Ot.getState();if(o&&N.isHandDetected&&i!==null&&s!==null){const z=i*Math.PI,P=Math.PI/2+s*(Math.PI/6);e.current.rotateTo(z,P,!0)}}}),F.jsx(G2,{ref:e,makeDefault:!0,minPolarAngle:.72,maxPolarAngle:2.12,minDistance:9.5,maxDistance:ra?ED:76,smoothTime:ra?.18:.22,draggingSmoothTime:.11,dollySpeed:ra?1.25:.9,polarRotateSpeed:.85,azimuthRotateSpeed:.95,truckSpeed:1.25,boundaryFriction:.15,...ra?{touches:SD}:{}})};function MD(){const[e,a]=X.useState(!1),i=nc.useRef(!1);return Pn(()=>{i.current||(i.current=!0,requestAnimationFrame(()=>a(!0)))}),e?F.jsx(X.Suspense,{fallback:null,children:F.jsx(a3,{files:"/christmas-tree/static/environment/potsdamer_platz_1k.hdr"})}):null}const CD=()=>F.jsxs(l2,{shadows:!0,dpr:[1,ra?1.5:2],gl:{antialias:!1,powerPreference:"high-performance",alpha:!1,stencil:!1,depth:!0},children:[F.jsx("color",{attach:"background",args:[$a.background]}),F.jsx(B2,{makeDefault:!0,position:[0,6,50],fov:40}),F.jsx(TD,{}),F.jsx("ambientLight",{intensity:.1,color:"#330011"}),F.jsx("spotLight",{position:[20,30,10],angle:.5,penumbra:1,intensity:2,color:"#fff0f5"}),F.jsx("pointLight",{position:[-10,5,-10],intensity:1.5,color:"#ffaa00"}),F.jsx("group",{position:[0,-2,0],children:F.jsx(gD,{})}),F.jsx(_D,{}),F.jsxs(wU,{enableNormalPass:!1,multisampling:ra?0:4,children:[F.jsx(LU,{luminanceThreshold:.2,mipmapBlur:!0,intensity:1.2,radius:.6,levels:ra?5:8}),F.jsx(PU,{eskil:!1,offset:.1,darkness:1}),F.jsx(OU,{mode:Si.ACES_FILMIC})]}),F.jsx(MD,{})]});export{CD as default};
