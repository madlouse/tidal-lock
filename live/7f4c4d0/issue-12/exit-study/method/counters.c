// Sample known children from the dedicated QA browser only. No process discovery or command line capture.
#include <errno.h>
#include <stdio.h>
#include <stdlib.h>
#include <time.h>
#include <unistd.h>
#include <libproc.h>
#include <sys/resource.h>
#include <sys/sysctl.h>
#include <mach/mach.h>
#include <mach/mach_time.h>
#include <signal.h>

static volatile sig_atomic_t stop=0;
static void done(int sig){(void)sig;stop=1;}
static double now(clockid_t id){
  struct timespec ts;
  if(clock_gettime(id,&ts))exit(2);
  return ts.tv_sec*1000.0+ts.tv_nsec*.000001;
}
static const double ns=1e-6;
static double scale;
static int stats(int p,struct proc_taskinfo*info,struct rusage_info_v4 *ru){
  if(proc_pidinfo(p,PROC_PIDTASKINFO,0,info,PROC_PIDTASKINFO_SIZE)!=PROC_PIDTASKINFO_SIZE)return 1;
  if(proc_pid_rusage(p,RUSAGE_INFO_V4,(rusage_info_t*)ru)!=0)return 2;
  return 0;
}
static int check(void){
  struct proc_taskinfo ti;
  struct rusage_info_v4 start,end;
  struct timespec c;
  int err=stats(getpid(),&ti,&start);
  if(err)return 3;
  double task=(ti.pti_total_user+ti.pti_total_system)*scale*ns;
  if(clock_gettime(CLOCK_PROCESS_CPUTIME_ID,&c))return 4;
  double cpu=c.tv_sec*1000.0+c.tv_nsec*ns;
  volatile double s=0;
  for(int i=0;i<14000000;i++)s+=i*.8;
  if(s<1 || stats(getpid(),&ti,&end))return 5;
  if(clock_gettime(CLOCK_PROCESS_CPUTIME_ID,&c))return 6;
  double ref=c.tv_sec*1000.0+c.tv_nsec*ns-cpu;
  double raw=((end.ri_user_time+end.ri_system_time)-(start.ri_user_time+start.ri_system_time))*ns;
  double taskdelta=(ti.pti_total_user+ti.pti_total_system)*scale*ns-task;
  printf("ref_cpu_ms=%.6f, task_cpu_ms=%.6f, usage_ns_ms=%.6f, ticks_ms=%.6f, timebase=%.6f\n",ref,taskdelta,raw,raw*scale,scale);
  return ref>15 && taskdelta>ref*.94 && taskdelta<ref*1.06 && raw*scale>ref*.94 && raw*scale<ref*1.06?0:7;
}
int main(int argc,char**argv){
  mach_timebase_info_data_t tb={0};
  if(mach_timebase_info(&tb)!=KERN_SUCCESS||!tb.denom)return 1;
  scale=(double)tb.numer/tb.denom;
  if(argc==1)return check();
  if(argc<3||argc>17)return 8;
  int cap=atoi(argv[1]),count=argc-2;
  if(cap<1||cap>250000)return 9;
  int pids[16]={0};uint64_t births[16]={0};
  for(int j=0;j<count;j++){pids[j]=atoi(argv[j+2]);if(pids[j]<=1)return 10;}
  signal(SIGTERM,done);signal(SIGINT,done);
  const mach_port_t host=mach_host_self();
  vm_statistics64_data_t vm={0};
  int pressure=0;size_t bytes=sizeof pressure;
  setvbuf(stdout,NULL,_IOFBF,131072);
  printf("sample,epoch_ms,clock_ms,host_sample,pressure,host_pagein,host_pageout,host_decomp,host_comp,host_swapin,host_swapout");
  for(int j=0;j<count;j++)printf(",r%d_valid,r%d_cpu_ms,r%d_sys_ms,r%d_faults,r%d_pageins,r%d_csw,r%d_footprint,r%d_read,r%d_ins,r%d_cycles",j,j,j,j,j,j,j,j,j,j);
  printf(",probe_ms\n");
  int last_host=0;
  for(int i=0;i<cap&&!stop;i++){
    if(getppid()==1)break;
    const double t=now(CLOCK_MONOTONIC_RAW),wall=now(CLOCK_REALTIME);
    if(i%10==0){
      mach_msg_type_number_t n=HOST_VM_INFO64_COUNT;
      if(host_statistics64(host,HOST_VM_INFO64,(host_info64_t)&vm,&n)!=KERN_SUCCESS)return 11;
      if(sysctlbyname("kern.memorystatus_vm_pressure_level",&pressure,&bytes,NULL,0)!=0)return 12;
      last_host=i;
    }
    printf("%d,%.3f,%.3f,%d,%d,%llu,%llu,%llu,%llu,%llu,%llu",i,wall,t,last_host,pressure,vm.pageins,vm.pageouts,vm.decompressions,vm.compressions,vm.swapins,vm.swapouts);
    for(int j=0;j<count;j++){
      struct proc_taskinfo ti={0};struct rusage_info_v4 ru={0};
      int err=stats(pids[j],&ti,&ru);
      if(i==0&&!err)births[j]=ru.ri_proc_start_abstime;
      if(!err&&births[j]!=ru.ri_proc_start_abstime)err=3;
      if(err){
        if(i==0)fprintf(stderr,"probe role=%d error=%d errno=%d\n",j,err,errno);
        printf(",0,0,0,0,0,0,0,0,0,0");
      }else printf(",1,%.5f,%.5f,%d,%d,%d,%llu,%llu,%llu,%llu",(ti.pti_total_user+ti.pti_total_system)*scale*ns,ti.pti_total_system*scale*ns,ti.pti_faults,ti.pti_pageins,ti.pti_csw,ru.ri_phys_footprint,ru.ri_diskio_bytesread,ru.ri_instructions,ru.ri_cycles);
    }
    printf(",%.4f\n",now(CLOCK_MONOTONIC_RAW)-t);
    if(i==0||i%120==0)fflush(stdout);
    usleep(10000);
  }
  return 0;
}
