//! TCP 端口转发器（开发工具，仅 std）。
//!
//! 背景：dx 0.7.12 的 devserver 在 Windows 上把 `--addr` 同时用作上游连接地址，
//! 而 Windows 的 connect() 到 0.0.0.0 无效，导致 `dx serve --addr 0.0.0.0`
//! 时所有请求挂起（app 子进程本身健康，直连其端口正常）。
//! 绕过：dx 跑在 127.0.0.1:28081，本工具把 0.0.0.0:28080 转发过去，
//! 公网与 localhost 的访问端口都保持 28080。
//!
//! 构建：rustc -O tools/tcp-forward.rs -o target/tcp-forward.exe
//! 运行：target/tcp-forward.exe 0.0.0.0:28080 127.0.0.1:28081

use std::io;
use std::net::{Shutdown, TcpListener, TcpStream};
use std::thread;

/// 双向拷贝，任方向 EOF 后半关闭写端，让对端也收尾。
fn pipe(client: TcpStream, upstream: TcpStream) {
    let mut c2 = client.try_clone().expect("clone client");
    let mut u2 = upstream.try_clone().expect("clone upstream");
    let up = thread::spawn(move || {
        let _ = io::copy(&mut c2, &mut u2);
        let _ = u2.shutdown(Shutdown::Write);
    });
    let mut client = client;
    let mut upstream = upstream;
    let _ = io::copy(&mut upstream, &mut client);
    let _ = client.shutdown(Shutdown::Write);
    let _ = up.join();
}

fn main() {
    let args: Vec<String> = std::env::args().collect();
    if args.len() != 3 {
        eprintln!("usage: tcp-forward <listen_addr:port> <target_addr:port>");
        std::process::exit(1);
    }
    let listener = TcpListener::bind(&args[1]).expect("bind listen address");
    eprintln!("tcp-forward: {} -> {}", args[1], args[2]);
    for conn in listener.incoming() {
        let Ok(client) = conn else { continue };
        let target = args[2].clone();
        thread::spawn(move || match TcpStream::connect(&target) {
            Ok(upstream) => pipe(client, upstream),
            Err(e) => eprintln!("tcp-forward: connect {target} failed: {e}"),
        });
    }
}
