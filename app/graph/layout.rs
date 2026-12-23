//! Force layout for the browser graph. Runs only in a disposable web worker.
//! The worker sends numeric positions and edge indices, never Markdown or files.
//! No allocator, OS, network, JavaScript imports or third-party dependencies.
#![no_main]

const MAX: usize = 768;
const EDGES: usize = 8192;

#[derive(Clone,Copy)]
#[repr(C)]
struct Node { x: f64, y: f64, vx: f64, vy: f64, project: f64 }
#[derive(Clone,Copy)]
#[repr(C)]
struct Edge { a: u32, b: u32, group: u32 }
static mut NODES: [Node;MAX] = [Node{x:0.,y:0.,vx:0.,vy:0.,project:0.};MAX];
static mut LINKS: [Edge;EDGES] = [Edge{a:0,b:0,group:0};EDGES];

#[no_mangle]
pub extern "C" fn nodes() -> *mut u8 { core::ptr::addr_of_mut!(NODES).cast() }
#[no_mangle]
pub extern "C" fn links() -> *mut u8 { core::ptr::addr_of_mut!(LINKS).cast() }

#[no_mangle]
pub extern "C" fn settle(n: usize, m: usize, steps: usize) -> u32 {
    if n>MAX || m>EDGES || steps>320 {return 0}
    // Each instance is private to one worker. No callbacks or concurrent access.
    let nodes = unsafe {core::slice::from_raw_parts_mut(nodes().cast::<Node>(),n)};
    let edges = unsafe {core::slice::from_raw_parts(links().cast::<Edge>(),m)};
    if edges.iter().any(|e| e.a as usize>=n || e.b as usize>=n) {return 0}
    for step in 0..steps {
        let alpha = 1.0 - step as f64 / steps as f64;
        for i in 0..n {
            let (left,right)=nodes.split_at_mut(i+1);
            let a = &mut left[i];
            for (j,b) in right.iter_mut().enumerate() {
                let mut dx=a.x-b.x;
                let mut dy=a.y-b.y;
                let mut d2=dx*dx+dy*dy;
                if d2>250000.0 {continue}
                if d2<0.01 {
                    dx= -((j+1) as f64)*0.1;
                    dy=0.1;
                    d2=dx*dx+dy*dy;
                }
                let strength=if a.project!=0.0 && b.project!=0.0 {12000.0} else {2200.0};
                let f=(strength/d2)*alpha;
                let d=d2.sqrt();
                let (fx,fy)=((dx/d)*f,(dy/d)*f);
                a.vx+=fx; a.vy+=fy;
                b.vx-=fx; b.vy-=fy;
            }
        }
        for e in edges {
            let (i,j)=(e.a as usize,e.b as usize);
            let dx=nodes[j].x-nodes[i].x;
            let dy=nodes[j].y-nodes[i].y;
            let d=(dx*dx+dy*dy).sqrt();
            if d==0.0 {continue}
            let (want,k)=if e.group!=0 {(85.0,0.06)} else {(110.0,0.025)};
            let f=(d-want)*k*alpha;
            let (fx,fy)=((dx/d)*f,(dy/d)*f);
            nodes[i].vx+=fx; nodes[i].vy+=fy;
            nodes[j].vx-=fx; nodes[j].vy-=fy;
        }
        for p in nodes.iter_mut() {
            p.vx=(p.vx-p.x*0.004*alpha)*0.6;
            p.vy=(p.vy-p.y*0.004*alpha)*0.6;
            p.x+=p.vx.clamp(-30.0,30.0);
            p.y+=p.vy.clamp(-30.0,30.0);
        }
    }
    1
}
