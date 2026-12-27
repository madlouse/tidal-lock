import * as T from 'three'

// One optically clear pane, cut to the inside of the active housing.
// The sight's point of aim lives on the camera, never on the coating.
export function eyepiece(probe,pupil){
  const segments=48
  const geometry=new T.CircleGeometry(.025,segments)
  const grade={value:new T.Vector3()}
  const relief={value:0}
  const material=new T.ShaderMaterial({
    transparent:true,depthWrite:false,toneMapped:false,
    uniforms:{pier:{value:probe||null},grade,relief,exitPupil:pupil||{value:new T.Vector3()}},
    vertexShader:`
      varying vec2 pane;
      varying vec3 ray;
      varying vec3 surface;
      void main(){
        pane=uv*2.-1.;
        vec4 p=modelMatrix*vec4(position,1.);
        ray=p.xyz-cameraPosition;
        surface=mat3(modelMatrix)*vec3(pane*.17,1.);
        gl_Position=projectionMatrix*viewMatrix*p;
      }`,
    fragmentShader:`
      uniform samplerCube pier;
      uniform vec3 grade,exitPupil;
      uniform float relief;
      varying vec2 pane;
      varying vec3 ray;
      varying vec3 surface;
      void main(){
        vec3 n=normalize(surface),d=normalize(ray);
        vec3 port=textureLod(pier,reflect(d,n),.78).rgb;
        float grazing=1.-smoothstep(.62,.991,-dot(d,n));
        float r=length(pane);
        float edge=smoothstep(.48,1.,r);
        float ring=smoothstep(.81,.971,r);
        float rim=ring*(1.-smoothstep(.962,1.,r));
        float sky=smoothstep(.02,.91,pane.y);
        vec3 tint=mix(grade,grade.bgr,.2*grazing);
        vec3 coat=tint*(.056+.313*sky+port*1.28);
        coat+=rim*vec3(.26,.36,.34)*(.34+.66*sky);
        // Keep the optical centre clear even at a bright horizon.
        float shade=.049+.141*sky*(.56+.44*edge)+.128*ring+.103*grazing;
        if(relief>0.){
          // Through a long tube the observer only sees the objective
          // inside the exit pupil. Hide the bore behind dark glass.
          // Measure in the same eye-space angles as the opaque pass,
          // feathering inside its cut even when the glass is oblique.
          vec3 at=mat3(viewMatrix)*ray;
          float radius=exitPupil.z;
          float dist=distance(at.xy/max(.001,-at.z),exitPupil.xy);
          float clear=smoothstep(.018,.131,radius)*
            (1.-smoothstep(.54,.981,dist/max(.001,radius)));
          vec3 mirror=vec3(.012,.022,.027)+port*vec3(.148,.244,.37);
          mirror+=vec3(.078,.134,.184)*sky*(.46+.54*grazing);
          mirror+=vec3(.05,.103,.151)*rim;
          coat=mix(mirror,coat,clear);
          shade=mix(1.,.053+.19*relief+.072*edge,clear);
        }
        gl_FragColor=vec4(coat,shade);
        #include <colorspace_fragment>
      }`
  })
  const glass=new T.Mesh(geometry,material)
  glass.name='Sight glass'
  function cut(id){
    const sr=id==='sr',smg=id==='smg'
    // Stretch the triangle fan radially to the rectangular window.
    // Keep its UV radius so the edge tint follows the actual gasket.
    const p=geometry.attributes.position
    for(let i=0;i<=segments;i++){
      const a=i*Math.PI*2/segments
      const x=Math.cos(a),y=Math.sin(a),ax=Math.abs(x),ay=Math.abs(y)
      const radius=sr?25.7:smg?
        1/Math.max((ax-.103*y)/21.7,ay/20.7):
        1/Math.max(ax/24,ay/21,(ax+ay)/38)
      p.setXY(i+1,x*radius/1000,y*radius/1000)
    }
    p.needsUpdate=true
    geometry.computeBoundingSphere()
    glass.position.z=sr?.117:0
    if(sr)grade.value.set(.3,.57,1)
    else if(smg)grade.value.set(.12,.92,.81)
    else grade.value.set(.23,.8,.9)
    relief.value=sr?.28:0
  }
  cut('ar')
  return {glass,cut,relief}
}
