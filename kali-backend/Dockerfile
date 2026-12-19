FROM kalilinux/kali-rolling

ENV DEBIAN_FRONTEND=noninteractive

# Install XFCE, Firefox ESR, noVNC, multi-language runtimes (Java 21, Python 3, Node, C, C++, Go, Rust, PHP, Ruby), D-Bus, pm-utils, X11 utilities
RUN apt-get update && apt-get install -y --no-install-recommends \
    sudo \
    passwd \
    bash \
    zsh \
    coreutils \
    procps \
    iproute2 \
    iputils-ping \
    dnsutils \
    net-tools \
    curl \
    wget \
    git \
    nano \
    vim \
    tree \
    unzip \
    python3 \
    python3-pip \
    nodejs \
    npm \
    gcc \
    g++ \
    golang-go \
    rustc \
    php-cli \
    ruby \
    postgresql \
    postgresql-contrib \
    sqlite3 \
    openssh-client \
    ca-certificates \
    kali-desktop-xfce \
    firefox-esr \
    xvfb \
    x11vnc \
    novnc \
    websockify \
    openjdk-21-jdk \
    netcat-openbsd \
    adwaita-icon-theme \
    hicolor-icon-theme \
    libgdk-pixbuf2.0-bin \
    librsvg2-common \
    shared-mime-info \
    pm-utils \
    dbus-x11 \
    desktop-base \
    x11-utils \
    xauth \
    && rm -rf /var/lib/apt/lists/*

# Install global tsx for TypeScript execution
RUN npm install -g tsx typescript

# Generate GDK Pixbuf loader cache for SVG and image support
RUN if [ -x /usr/lib/x86_64-linux-gnu/gdk-pixbuf-2.0/gdk-pixbuf-query-loaders ]; then \
      /usr/lib/x86_64-linux-gnu/gdk-pixbuf-2.0/gdk-pixbuf-query-loaders --update-cache; \
    fi

# Configure JAVA_HOME and add to PATH
ENV JAVA_HOME=/usr/lib/jvm/java-21-openjdk-amd64
ENV PATH="${JAVA_HOME}/bin:${PATH}"

# Verify Java installation during Docker build step
RUN java -version && \
    javac -version && \
    which java && \
    which javac

# Create non-root developer user `krishna` with sudo access
RUN useradd -m -s /bin/bash -G sudo krishna \
    && echo "krishna:kali" | chpasswd \
    && echo "root:kali" | chpasswd

# Ensure PostgreSQL listens on 127.0.0.1:5432 inside the container
RUN service postgresql start && \
    su - postgres -c "psql -c \"CREATE USER krishna WITH SUPERUSER PASSWORD 'kali';\"" && \
    service postgresql stop

# Set up PTY, Java 21, and DB gateway server
WORKDIR /opt/kali-pty
COPY package.json server.js javaRunner.js codeRunner.js startup.sh ./
RUN npm install --omit=dev
RUN chmod +x startup.sh

EXPOSE 8080 6080

CMD ["/opt/kali-pty/startup.sh"]
